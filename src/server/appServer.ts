import crypto from 'node:crypto';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import { ConfigManager } from '../config/configManager.js';
import { createClassicHighlightTiers, createDefaultGearTiers, createDefaultLevelStages, createDefaultTiers, createNeverSinkGroupRules, getPoe2DefaultFilterDirInfo, strictnessDefaults } from '../config/defaults.js';
import {
  applySettingsImport,
  buildExportBundle,
  buildSettingsExportFilename,
  parseSettingsBundle,
  type SettingsImportMode
} from '../config/settingsBundle.js';
import { applyGithubUpdate } from './githubUpdater.js';
import type {
  FilterGenerationResult,
  FilterGroupKey,
  GroupRule,
  ItemOverrideRule,
  MarketSnapshot,
  PriceCheckResult,
  StrictnessPreset
} from '../config/types.js';
import { buildMarketFilter } from '../filter/filterGenerator.js';
import { generateAndWriteFilter } from '../filter/filterPatcher.js';
import { DEFAULT_BASE_LISTS, resolveEffectiveBaseLists } from '../filter/goodGearBases.js';
import { inspectActiveFilterHighlights } from '../filter/highlightedInspector.js';
import {
  CORE_KEEP_CURRENCIES,
  findHideStartAreaLevel,
  getEffectiveExaltedValue,
  groupUniquesByBaseType,
  itemRuleKey,
  resolveTier
} from '../filter/tierResolver.js';
import { MarketAggregator } from '../market/marketAggregator.js';
import { OfficialItemCatalogClient } from '../market/officialItemCatalog.js';
import { matchesMarketSearch } from '../market/searchMatcher.js';
import { parsePoeItemText } from '../parser/itemParser.js';
import { evaluateItemPrice } from '../trade/priceChecker.js';
import { Trade2Client, type MatchedTradeStat } from '../trade/trade2Client.js';
import { WindowsClipboardWatcher } from '../watcher/clipboardWatcher.js';

interface ExtendedPriceCheck extends PriceCheckResult {
  matchedStats: MatchedTradeStat[];
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(payload));
}

function dedupeDisplayItems<
  T extends {
    itemKind: string;
    category: string;
    name: string;
    baseType: string;
    gemLevel?: number;
    exaltedValue: number;
    inGame?: { action: 'Show' | 'Hide'; isHighlighted: boolean } | null;
  }
>(items: T[]): T[] {
  const byKey = new Map<string, { primary: T; bases: string[] }>();
  const order: string[] = [];

  for (const item of items) {
    const key =
      item.category === 'uncut_gems' && typeof item.gemLevel === 'number'
        ? `gem:${item.name.trim().toLowerCase()}|${item.gemLevel}`
        : `${item.itemKind}:${item.name.trim().toLowerCase()}`;

    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, { primary: item, bases: [item.baseType] });
      order.push(key);
      continue;
    }

    if (!existing.bases.includes(item.baseType)) {
      existing.bases.push(item.baseType);
    }

    // Prefer non-Runemastered / non-Runeforged base as the primary display row
    const curIsVariant = /^rune(?:mastered|forged)\s+/i.test(existing.primary.baseType);
    const nextIsVariant = /^rune(?:mastered|forged)\s+/i.test(item.baseType);
    const nextBetterHighlight = Boolean(item.inGame?.isHighlighted && !existing.primary.inGame?.isHighlighted);
    const nextHigherPrice = item.exaltedValue > existing.primary.exaltedValue;

    if (nextBetterHighlight || nextHigherPrice || (curIsVariant && !nextIsVariant)) {
      existing.primary = item;
    }
  }

  return order.map((key) => {
    const entry = byKey.get(key)!;
    if (entry.bases.length > 1) {
      const sortedBases = [...entry.bases].sort((a, b) => {
        const av = /^rune(?:mastered|forged)\s+/i.test(a) ? 1 : 0;
        const bv = /^rune(?:mastered|forged)\s+/i.test(b) ? 1 : 0;
        return av - bv;
      });
      return {
        ...entry.primary,
        baseType: sortedBases[0]
      };
    }
    return entry.primary;
  });
}

async function readJsonBody<T>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (!text) return {} as T;
  return JSON.parse(text) as T;
}

function isLocalOrigin(req: IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const u = new URL(origin);
    return u.hostname === '127.0.0.1' || u.hostname === 'localhost';
  } catch {
    return false;
  }
}

export class Poe2FilterAppServer {
  private readonly configManager = new ConfigManager();
  private readonly market = new MarketAggregator();
  private readonly catalogClient = new OfficialItemCatalogClient();
  private readonly trade2 = new Trade2Client();
  private readonly watcher = new WindowsClipboardWatcher();
  private readonly sseClients = new Set<ServerResponse>();

  private snapshot: MarketSnapshot | null = null;
  private lastFilterResult: Omit<FilterGenerationResult, 'filterText'> | null = null;
  private recentChecks: ExtendedPriceCheck[] = [];
  private syncTimer: NodeJS.Timeout | null = null;
  private filterWriteTimer: NodeJS.Timeout | null = null;
  private inFlightSync: Promise<{
    snapshot: MarketSnapshot;
    filterResult: FilterGenerationResult;
  }> | null = null;
  private nextAutoSyncAt: string | null = null;
  private lastAutoSyncError: string | null = null;
  private server: http.Server | null = null;

  private readonly instanceId = crypto.randomUUID();
  private updating = false;

  constructor(private readonly restart: () => void) {}

  async init(): Promise<void> {
    const config = await this.configManager.load();

    this.snapshot = await this.market.getCachedSnapshot(config.league);

    this.watcher.on('item', (rawText: string) => {
      void this.handleClipboardItem(rawText);
    });
    this.watcher.on('error', (err: Error) => {
      this.broadcast('watcher-error', { message: err.message });
    });

    if (config.clipboardWatcherEnabled) {
      this.watcher.start();
    }

    this.rescheduleAutoSync();

    if (config.autoSyncMinutes > 0 && this.isSnapshotStale(config.autoSyncMinutes)) {
      void this.syncAndRebuildFilter(true).catch((err) => {
        const message = err instanceof Error ? err.message : String(err);
        this.lastAutoSyncError = message;
        console.error('[AutoSync] Startup sync failed:', message);
        this.broadcast('sync-error', { message });
      });
    }
  }

  private isSnapshotStale(maxAgeMinutes: number): boolean {
    if (!this.snapshot) return true;
    const ageMs = Date.now() - Date.parse(this.snapshot.updatedAt);
    return !Number.isFinite(ageMs) || ageMs < 0 || ageMs >= maxAgeMinutes * 60_000;
  }

  private broadcast(event: string, data: unknown): void {
    const line = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of this.sseClients) {
      client.write(line);
    }
  }

  private scheduleFilterRebuild(delayMs = 250): void {
    if (this.filterWriteTimer) {
      clearTimeout(this.filterWriteTimer);
      this.filterWriteTimer = null;
    }

    this.filterWriteTimer = setTimeout(() => {
      this.filterWriteTimer = null;
      const config = this.configManager.get();
      const snap = this.snapshot;
      if (!snap) return;
      void generateAndWriteFilter(config, snap)
        .then((resFilter) => {
          const { filterText: _omitted, ...summary } = resFilter;
          this.lastFilterResult = summary;
          this.broadcast('filter-generated', summary);
        })
        .catch((err) => {
          const message = err instanceof Error ? err.message : String(err);
          console.error('[AutoWrite] Failed to write .filter:', message);
          this.broadcast('sync-error', { message: `Ошибка записи .filter: ${message}` });
        });
    }, delayMs);
  }

  private rescheduleAutoSync(): void {
    if (this.syncTimer) {
      clearInterval(this.syncTimer);
      this.syncTimer = null;
    }

    const minutes = this.configManager.get().autoSyncMinutes;
    if (minutes > 0) {
      const intervalMs = minutes * 60_000;
      this.nextAutoSyncAt = new Date(Date.now() + intervalMs).toISOString();
      this.syncTimer = setInterval(() => {
        this.nextAutoSyncAt = new Date(Date.now() + intervalMs).toISOString();
        void this.syncAndRebuildFilter(true).catch((err) => {
          const message = err instanceof Error ? err.message : String(err);
          this.lastAutoSyncError = message;
          console.error('[AutoSync] Scheduled sync failed:', message);
          this.broadcast('sync-error', { message });
        });
      }, intervalMs);
    } else {
      this.nextAutoSyncAt = null;
    }
  }

  async syncAndRebuildFilter(forceRefresh = true): Promise<{
    snapshot: MarketSnapshot;
    filterResult: FilterGenerationResult;
  }> {
    if (this.inFlightSync) {
      return this.inFlightSync;
    }

    const run = (async () => {
      const config = this.configManager.get();
      const snapshot = await this.market.getSnapshot(config.league, {
        forceRefresh,
        cacheTtlMinutes: config.cacheTtlMinutes
      });
      this.snapshot = snapshot;
      const filterResult = await generateAndWriteFilter(config, snapshot);
      const { filterText: _omitted, ...summary } = filterResult;
      this.lastFilterResult = summary;
      this.lastAutoSyncError = null;

      this.broadcast('market-synced', {
        league: snapshot.league,
        updatedAt: snapshot.updatedAt,
        rates: snapshot.rates,
        itemCount: snapshot.items.length,
        sourcesStatus: snapshot.sourcesStatus,
        filterResult: summary,
        nextAutoSyncAt: this.nextAutoSyncAt
      });

      return { snapshot, filterResult };
    })();

    this.inFlightSync = run;
    try {
      return await run;
    } finally {
      this.inFlightSync = null;
    }
  }

  private async evaluateWithMods(
    rawText: string,
    source: 'clipboard' | 'manual'
  ): Promise<ExtendedPriceCheck | null> {
    const config = this.configManager.get();
    if (!this.snapshot) {
      this.snapshot = await this.market.getCachedSnapshot(config.league);
    }
    const base = evaluateItemPrice(rawText, this.snapshot, config, this.trade2, source);
    if (!base) return null;

    let matchedStats: MatchedTradeStat[] = [];
    if (base.parsed.mods.length > 0) {
      matchedStats = await this.trade2.matchMods(base.parsed.mods).catch(() => []);
    }

    const full: ExtendedPriceCheck = { ...base, matchedStats };
    this.recentChecks = [full, ...this.recentChecks].slice(0, 25);
    return full;
  }

  private async handleClipboardItem(rawText: string): Promise<void> {
    const checked = await this.evaluateWithMods(rawText, 'clipboard');
    if (checked) {
      this.broadcast('price-check', checked);
    }
  }

  private async handleApi(req: IncomingMessage, res: ServerResponse, pathname: string, url: URL): Promise<void> {
    try {
      if (req.method === 'GET' && pathname === '/api/events') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive'
        });
        res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
        this.sseClients.add(res);
        req.on('close', () => {
          this.sseClients.delete(res);
        });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/state') {
        const cfg = this.configManager.get();
        const defaultInfo = getPoe2DefaultFilterDirInfo();
        const configuredDir = cfg.filter.outputDirectory ? path.resolve(cfg.filter.outputDirectory) : '';
        return sendJson(res, 200, {
          config: this.configManager.getPublicConfig(),
          watcherRunning: this.watcher.isRunning(),
          syncInProgress: this.inFlightSync !== null,
          nextAutoSyncAt: this.nextAutoSyncAt,
          lastAutoSyncError: this.lastAutoSyncError,
          filterDirectoryInfo: {
            defaultDir: defaultInfo.defaultDir,
            defaultDirExists: defaultInfo.exists,
            outputDirectory: configuredDir,
            outputDirectoryExists: configuredDir ? fsSync.existsSync(configuredDir) : false
          },
          snapshotSummary: this.snapshot
            ? {
                league: this.snapshot.league,
                updatedAt: this.snapshot.updatedAt,
                rates: this.snapshot.rates,
                itemCount: this.snapshot.items.length,
                sourcesStatus: this.snapshot.sourcesStatus
              }
            : null,
          lastFilterResult: this.lastFilterResult,
          recentChecks: this.recentChecks
        });
      }

      if (req.method === 'GET' && pathname === '/api/icon') {
        const rawUrl = (url.searchParams.get('url') ?? '').trim();
        let parsed: URL;
        try {
          parsed = new URL(rawUrl);
        } catch {
          return sendJson(res, 400, { error: 'Invalid url' });
        }
        const ALLOWED_HOSTS = new Set(['assets.poe.ninja', 'web.poecdn.com']);
        if (parsed.protocol !== 'https:' || !ALLOWED_HOSTS.has(parsed.hostname)) {
          return sendJson(res, 403, { error: 'Host not allowed' });
        }

        const hash = crypto.createHash('sha1').update(parsed.href).digest('hex');
        const ext = parsed.pathname.toLowerCase().endsWith('.png')
          ? '.png'
          : parsed.pathname.toLowerCase().endsWith('.webp')
            ? '.webp'
            : '.bin';
        const cacheDir = path.resolve(process.cwd(), 'data', 'cache', 'icons');
        const cacheFile = path.join(cacheDir, `${hash}${ext}`);
        const contentType =
          ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'application/octet-stream';

        try {
          const cached = await fs.readFile(cacheFile);
          res.writeHead(200, {
            'Content-Type': contentType,
            'Cache-Control': 'public, max-age=604800'
          });
          res.end(cached);
          return;
        } catch {
          // cache miss, fetch upstream
        }

        try {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 8000);
          const upstream = await fetch(parsed.href, {
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
              Accept: 'image/webp,image/png,image/*,*/*;q=0.8'
            },
            signal: controller.signal
          }).finally(() => clearTimeout(timeout));

          if (!upstream.ok) {
            res.writeHead(upstream.status);
            res.end();
            return;
          }

          const arrBuf = await upstream.arrayBuffer();
          const buf = Buffer.from(arrBuf);
          const upType = upstream.headers.get('content-type') || contentType;

          await fs.mkdir(cacheDir, { recursive: true });
          await fs.writeFile(cacheFile, buf).catch(() => {});

          res.writeHead(200, {
            'Content-Type': upType,
            'Cache-Control': 'public, max-age=604800'
          });
          res.end(buf);
          return;
        } catch {
          res.writeHead(502);
          res.end();
          return;
        }
      }

      if (req.method === 'GET' && pathname === '/api/leagues') {
        const leagues = await this.market.listLeagues();
        return sendJson(res, 200, { leagues });
      }

      if (req.method === 'PUT' && pathname === '/api/config') {
        const patch = await readJsonBody<Record<string, unknown>>(req);
        const prevLeague = this.configManager.get().league;
        const updated = await this.configManager.update(patch);

        if (updated.clipboardWatcherEnabled && !this.watcher.isRunning()) {
          this.watcher.start();
        } else if (!updated.clipboardWatcherEnabled && this.watcher.isRunning()) {
          this.watcher.stop();
        }

        if (updated.league !== prevLeague) {
          this.snapshot = await this.market.getCachedSnapshot(updated.league);
        }

        this.rescheduleAutoSync();
        if (this.snapshot && ('filter' in patch || updated.league !== prevLeague)) {
          this.scheduleFilterRebuild();
        }
        return sendJson(res, 200, {
          config: this.configManager.getPublicConfig(),
          watcherRunning: this.watcher.isRunning(),
          autoWriteScheduled: Boolean(this.snapshot && ('filter' in patch || updated.league !== prevLeague))
        });
      }

      if (req.method === 'POST' && pathname === '/api/config/preset') {
        const body = await readJsonBody<{ strictness: StrictnessPreset }>(req);
        const strictness = body.strictness ?? 'semi-strict';
        const current = this.configManager.get();
        const nextTiers = createDefaultTiers(strictness);
        const bTier = nextTiers.find((t) => t.id === 'B');
        const updated = await this.configManager.update({
          filter: {
            ...current.filter,
            strictness,
            ...strictnessDefaults(strictness),
            highlightThreshold: { value: bTier?.minValue ?? 5, unit: 'exalted' },
            levelStages: createDefaultLevelStages(strictness),
            tiers: nextTiers
          }
        });
        if (this.snapshot) {
          this.scheduleFilterRebuild();
        }
        return sendJson(res, 200, { config: this.configManager.getPublicConfig(), strictness: updated.filter.strictness });
      }

      if (req.method === 'POST' && pathname === '/api/config/default-highlights') {
        const current = this.configManager.get();
        const nsDefaults = strictnessDefaults('semi-strict');
        const nsGroupRules = createNeverSinkGroupRules();
        const nextGroupRules = { ...(current.filter.groupRules ?? {}) };
        for (const k of ['currency', 'uniques'] as const) {
          const rule = nextGroupRules[k];
          if (rule?.customStyle) {
            if (rule.visibility === 'auto') {
              delete nextGroupRules[k];
            } else {
              nextGroupRules[k] = { visibility: rule.visibility };
            }
          }
        }
        for (const [k, nsRule] of Object.entries(nsGroupRules)) {
          const key = k as keyof typeof nsGroupRules;
          const prev = nextGroupRules[key];
          nextGroupRules[key] = {
            visibility: prev?.visibility ?? nsRule!.visibility,
            customStyle: nsRule!.customStyle
          };
        }
        const nextTiers = createClassicHighlightTiers('semi-strict');
        const nextGearTiers = createDefaultGearTiers();
        const updated = await this.configManager.update({
          filter: {
            ...current.filter,
            strictness: 'semi-strict',
            ...nsDefaults,
            classicHighlightTheme: true,
            tiers: nextTiers,
            gearTiers: nextGearTiers,
            groupRules: nextGroupRules
          }
        });

        let filterResultSummary = undefined;
        if (this.snapshot) {
          if (this.filterWriteTimer) {
            clearTimeout(this.filterWriteTimer);
            this.filterWriteTimer = null;
          }
          const resFilter = await generateAndWriteFilter(updated, this.snapshot);
          const { filterText: _omitted, ...summary } = resFilter;
          this.lastFilterResult = summary;
          filterResultSummary = summary;
          this.broadcast('filter-generated', summary);
        }

        return sendJson(res, 200, {
          ok: true,
          config: this.configManager.getPublicConfig(),
          filterResult: filterResultSummary
        });
      }

      if (req.method === 'GET' && pathname === '/api/config/export') {
        const config = this.configManager.get();
        const bundle = buildExportBundle(config);
        const filename = buildSettingsExportFilename(config.filter.filterName);
        const body = JSON.stringify(bundle, null, 2);
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Cache-Control': 'no-store'
        });
        res.end(body);
        return;
      }

      if (req.method === 'POST' && pathname === '/api/config/import') {
        let body: {
          data?: unknown;
          mode?: SettingsImportMode;
          applyLeague?: boolean;
          dryRun?: boolean;
        };
        try {
          body = await readJsonBody(req);
        } catch {
          return sendJson(res, 400, { error: 'Не удалось прочитать JSON-файл настроек.' });
        }

        let parsed;
        try {
          parsed = parseSettingsBundle(body.data);
        } catch (err) {
          return sendJson(res, 400, { error: err instanceof Error ? err.message : String(err) });
        }

        if (body.dryRun) {
          return sendJson(res, 200, { ok: true, summary: parsed.summary });
        }

        const mode: SettingsImportMode = body.mode === 'merge' ? 'merge' : 'replace';
        const applyLeague = body.applyLeague !== false;
        const current = this.configManager.get();
        const prevLeague = current.league;
        const patch = applySettingsImport(current, parsed.bundle, { mode, applyLeague });

        const updated = await this.configManager.update(patch);
        const leagueChanged = updated.league !== prevLeague;
        if (leagueChanged) {
          this.snapshot = await this.market.getCachedSnapshot(updated.league);
        }

        let filterResultSummary = undefined;
        if (this.snapshot) {
          if (this.filterWriteTimer) {
            clearTimeout(this.filterWriteTimer);
            this.filterWriteTimer = null;
          }
          const resFilter = await generateAndWriteFilter(updated, this.snapshot);
          const { filterText: _omitted, ...summary } = resFilter;
          this.lastFilterResult = summary;
          filterResultSummary = summary;
          this.broadcast('filter-generated', summary);
        }

        return sendJson(res, 200, {
          ok: true,
          mode,
          leagueChanged,
          summary: parsed.summary,
          config: this.configManager.getPublicConfig(),
          filterResult: filterResultSummary
        });
      }

      if (req.method === 'GET' && pathname === '/api/update/github/status') {
        return sendJson(res, 200, { instanceId: this.instanceId, updating: this.updating });
      }

      if (req.method === 'POST' && pathname === '/api/update/github/apply') {
        if (!isLocalOrigin(req) || !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host ?? '') ||
            req.headers['x-poe2-update'] !== '1') {
          return sendJson(res, 403, { error: 'Обновление доступно только из локального интерфейса.' });
        }
        if (this.updating) return sendJson(res, 409, { error: 'Обновление уже выполняется.' });
        this.updating = true;
        try {
          const result = await applyGithubUpdate();
          if (result.updated) {
            // Restart after the response, even if the user closed the browser tab.
            if (res.destroyed) this.restart();
            else res.once('close', this.restart);
          } else {
            this.updating = false;
          }
          return sendJson(res, 200, { ...result, instanceId: this.instanceId });
        } catch (err) {
          this.updating = false;
          console.error('GitHub update:', err);
          const message = err instanceof Error && !('code' in err)
            ? err.message : 'Не удалось обновить приложение. Проверьте Git и доступ к папке проекта.';
          return sendJson(res, 400, { error: message });
        }
      }

      if (req.method === 'GET' && pathname === '/api/market') {
        const config = this.configManager.get();
        const snapshot = this.snapshot ?? (await this.market.getCachedSnapshot(config.league));
        if (!snapshot) {
          return sendJson(res, 200, {
            snapshot: null,
            items: [],
            ambiguousUniques: []
          });
        }
        this.snapshot = snapshot;

        const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
        const category = url.searchParams.get('category') ?? 'all';
        const tierFilter = url.searchParams.get('tier') ?? 'all';
        const ruleFilter = url.searchParams.get('ruleFilter') ?? 'all';
        const areaLevel = Math.min(100, Math.max(1, Number.parseInt(url.searchParams.get('areaLevel') ?? '80', 10) || 80));
        const limit = Math.min(2000, Math.max(10, Number.parseInt(url.searchParams.get('limit') ?? '200', 10) || 200));

        const itemRules = config.filter.itemRules ?? {};
        const groupRules = config.filter.groupRules ?? {};
        const highlightInspection = inspectActiveFilterHighlights(config, snapshot, areaLevel);

        const categoryIcons: Record<string, string | null> = {};
        const categoryCounts: Record<string, number> = { all: 0 };
        const orbIcons: Record<'exalted' | 'divine' | 'chaos', string | null> = {
          exalted: null,
          divine: null,
          chaos: null
        };

        const uniqueByBase = new Map<string, Array<{ name: string; ruName?: string; exaltedValue: number }>>();
        for (const it of snapshot.items) {
          if (it.itemKind !== 'unique') continue;
          const bKey = it.baseType.trim().toLowerCase();
          const list = uniqueByBase.get(bKey) ?? [];
          if (!list.some((x) => x.name.toLowerCase() === it.name.toLowerCase())) {
            list.push({ name: it.name, ruName: it.ruName, exaltedValue: getEffectiveExaltedValue(it, snapshot.rates) });
          }
          uniqueByBase.set(bKey, list);
        }

        const allEnriched = snapshot.items.map((item) => {
          const nameLower = item.name.trim().toLowerCase();
          if (nameLower === 'exalted orb' && item.iconUrl) orbIcons.exalted = item.iconUrl;
          if (nameLower === 'divine orb' && item.iconUrl) orbIcons.divine = item.iconUrl;
          if (nameLower === 'chaos orb' && item.iconUrl) orbIcons.chaos = item.iconUrl;
          const ruleKey = itemRuleKey(item);
          const itemRule = itemRules[ruleKey] ?? null;
          const groupRule = groupRules[item.category] ?? null;
          const baseRule = item.itemKind === 'unique' ? itemRules[`base:${item.baseType.trim()}`] : undefined;
          const baseHidden = Boolean(
            baseRule &&
              (!baseRule.rarity || baseRule.rarity === 'Any' || baseRule.rarity === 'Unique') &&
              baseRule.visibility === 'hide'
          );
          const sharedBaseSiblings =
            item.itemKind === 'unique'
              ? (uniqueByBase.get(item.baseType.trim().toLowerCase()) ?? [])
                  .filter((x) => x.name.toLowerCase() !== item.name.toLowerCase())
                  .sort((a, b) => b.exaltedValue - a.exaltedValue)
              : [];
          const effectiveEx = getEffectiveExaltedValue(item, snapshot.rates);
          const baseTier = resolveTier(effectiveEx, config.filter.tiers, snapshot.rates);
          const tier = itemRule?.tierOverride ?? baseTier;
          const inGame = highlightInspection.evaluations.get(item.id) ?? null;
          const hideAtAreaLevel =
            config.filter.autoLevelScaling &&
            !CORE_KEEP_CURRENCIES.has(item.baseType) &&
            (!itemRule || itemRule.visibility === 'auto') &&
            (!groupRule || groupRule.visibility === 'auto')
              ? findHideStartAreaLevel(effectiveEx, config.filter.levelStages ?? [])
              : null;
          if (!categoryIcons[item.category] && item.iconUrl) {
            categoryIcons[item.category] = item.iconUrl;
          }
          if (item.category === 'uniques' && item.rawCategory) {
            const subKey = `unique:${item.rawCategory.toLowerCase()}`;
            if (!categoryIcons[subKey] && item.iconUrl) {
              categoryIcons[subKey] = item.iconUrl;
            }
          }
          return {
            ...item,
            exaltedValue: effectiveEx,
            divineValue:
              snapshot.rates.divineInExalted > 0
                ? effectiveEx / snapshot.rates.divineInExalted
                : item.divineValue,
            chaosValue:
              snapshot.rates.chaosInExalted > 0
                ? effectiveEx / snapshot.rates.chaosInExalted
                : item.chaosValue,
            ruleKey,
            itemRule,
            groupRule,
            tier,
            inGame,
            baseHidden,
            sharedBaseSiblings,
            hideAtAreaLevel
          };
        });

        const matchingWithoutCategoryRaw = allEnriched.filter((item) => {
          if (tierFilter !== 'all' && item.tier !== tierFilter) return false;
          if (ruleFilter === 'highlighted' && !item.inGame?.isHighlighted) return false;
          if (ruleFilter === 'overridden' && !item.itemRule) return false;
          if (ruleFilter === 'hidden' && item.itemRule?.visibility !== 'hide' && item.groupRule?.visibility !== 'hide' && item.inGame?.action !== 'Hide') {
            return false;
          }
          if (ruleFilter === 'shown' && item.itemRule?.visibility !== 'show') return false;
          if (ruleFilter === 'custom_color' && !item.itemRule?.customStyle) return false;
          if (q && !matchesMarketSearch(item, q)) {
            return false;
          }
          return true;
        });

        const matchingWithoutCategory = dedupeDisplayItems(matchingWithoutCategoryRaw);
        const dedupedHighlightedCount = dedupeDisplayItems(
          allEnriched.filter((item) => Boolean(item.inGame?.isHighlighted))
        ).length;

        categoryCounts.all = matchingWithoutCategory.length;
        for (const item of matchingWithoutCategory) {
          categoryCounts[item.category] = (categoryCounts[item.category] ?? 0) + 1;
          if (item.category === 'uniques' && item.rawCategory) {
            const subKey = `unique:${item.rawCategory.toLowerCase()}`;
            categoryCounts[subKey] = (categoryCounts[subKey] ?? 0) + 1;
          }
        }

        const enriched =
          category === 'all'
            ? matchingWithoutCategory
            : category.startsWith('unique:')
              ? matchingWithoutCategory.filter(
                  (item) =>
                    item.category === 'uniques' &&
                    item.rawCategory.toLowerCase() === category.slice('unique:'.length).toLowerCase()
                )
              : matchingWithoutCategory.filter((item) => item.category === category);

        const ambiguousUniques = groupUniquesByBaseType(
          snapshot.items,
          config.filter.tiers,
          snapshot.rates,
          itemRules,
          groupRules
        ).filter((g) => g.isAmbiguous);

        const catalogForCounts = await this.catalogClient.getCatalog(false);
        if (catalogForCounts) {
          let totalBases = 0;
          for (const gId of ['weapon', 'armour', 'accessory', 'flask', 'jewel']) {
            const cnt = catalogForCounts.baseTypesByGroup.get(gId)?.length ?? 0;
            categoryCounts[`base:${gId}`] = cnt;
            totalBases += cnt;
          }
          categoryCounts['base:all'] = totalBases;
        }

        return sendJson(res, 200, {
          league: snapshot.league,
          updatedAt: snapshot.updatedAt,
          rates: snapshot.rates,
          sourcesStatus: snapshot.sourcesStatus,
          areaLevel,
          highlightedCount: dedupedHighlightedCount,
          staticRulesCount: highlightInspection.staticRules.length,
          categoryCounts,
          categoryIcons,
          orbIcons,
          totalMatching: enriched.length,
          items: enriched.slice(0, limit),
          ambiguousUniques
        });
      }

      if (req.method === 'GET' && pathname === '/api/filter/highlighted') {
        const config = this.configManager.get();
        const snapshot = this.snapshot ?? (await this.market.getCachedSnapshot(config.league));
        if (!snapshot) {
          return sendJson(res, 200, {
            areaLevel: 80,
            league: config.league,
            updatedAt: null,
            rates: null,
            highlightedCount: 0,
            highlightedItems: [],
            staticRules: []
          });
        }
        this.snapshot = snapshot;

        const areaLevel = Math.min(100, Math.max(1, Number.parseInt(url.searchParams.get('areaLevel') ?? '80', 10) || 80));
        const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
        const category = url.searchParams.get('category') ?? 'all';
        const itemRules = config.filter.itemRules ?? {};
        const groupRules = config.filter.groupRules ?? {};

        const inspection = inspectActiveFilterHighlights(config, snapshot, areaLevel);
        const categoryIcons: Record<string, string | null> = {};
        const categoryCounts: Record<string, number> = { all: 0 };
        const orbIcons: Record<'exalted' | 'divine' | 'chaos', string | null> = {
          exalted: null,
          divine: null,
          chaos: null
        };

        const allHighlightedRaw = snapshot.items
          .map((item) => {
            const nameLower = item.name.trim().toLowerCase();
            if (nameLower === 'exalted orb' && item.iconUrl) orbIcons.exalted = item.iconUrl;
            if (nameLower === 'divine orb' && item.iconUrl) orbIcons.divine = item.iconUrl;
            if (nameLower === 'chaos orb' && item.iconUrl) orbIcons.chaos = item.iconUrl;
            if (!categoryIcons[item.category] && item.iconUrl) {
              categoryIcons[item.category] = item.iconUrl;
            }
            if (item.category === 'uniques' && item.rawCategory) {
              const subKey = `unique:${item.rawCategory.toLowerCase()}`;
              if (!categoryIcons[subKey] && item.iconUrl) {
                categoryIcons[subKey] = item.iconUrl;
              }
            }
            const inGame = inspection.evaluations.get(item.id);
            if (!inGame || !inGame.isHighlighted) return null;
            const ruleKey = itemRuleKey(item);
            const itemRule = itemRules[ruleKey] ?? null;
            const groupRule = groupRules[item.category] ?? null;
            const effectiveEx = getEffectiveExaltedValue(item, snapshot.rates);
            const baseTier = resolveTier(effectiveEx, config.filter.tiers, snapshot.rates);
            const tier = itemRule?.tierOverride ?? baseTier;
            const hideAtAreaLevel =
              config.filter.autoLevelScaling &&
              !CORE_KEEP_CURRENCIES.has(item.baseType) &&
              (!itemRule || itemRule.visibility === 'auto') &&
              (!groupRule || groupRule.visibility === 'auto')
                ? findHideStartAreaLevel(effectiveEx, config.filter.levelStages ?? [])
                : null;
            return {
              ...item,
              exaltedValue: effectiveEx,
              divineValue:
                snapshot.rates.divineInExalted > 0
                  ? effectiveEx / snapshot.rates.divineInExalted
                  : item.divineValue,
              chaosValue:
                snapshot.rates.chaosInExalted > 0
                  ? effectiveEx / snapshot.rates.chaosInExalted
                  : item.chaosValue,
              ruleKey,
              itemRule,
              groupRule,
              tier,
              inGame,
              hideAtAreaLevel
            };
          })
          .filter((item): item is NonNullable<typeof item> => item !== null);

        const allHighlightedDeduped = dedupeDisplayItems(allHighlightedRaw);
        const allHighlighted = allHighlightedDeduped.filter((item) =>
          q ? matchesMarketSearch(item, q) : true
        );

        categoryCounts.all = allHighlighted.length;
        for (const item of allHighlighted) {
          categoryCounts[item.category] = (categoryCounts[item.category] ?? 0) + 1;
          if (item.category === 'uniques' && item.rawCategory) {
            const subKey = `unique:${item.rawCategory.toLowerCase()}`;
            categoryCounts[subKey] = (categoryCounts[subKey] ?? 0) + 1;
          }
        }

        const highlightedItems =
          category === 'all'
            ? allHighlighted
            : category.startsWith('unique:')
              ? allHighlighted.filter(
                  (item) =>
                    item.category === 'uniques' &&
                    item.rawCategory.toLowerCase() === category.slice('unique:'.length).toLowerCase()
                )
              : allHighlighted.filter((item) => item.category === category);

        return sendJson(res, 200, {
          league: snapshot.league,
          updatedAt: snapshot.updatedAt,
          rates: snapshot.rates,
          areaLevel,
          filterName: config.filter.filterName,
          lastFilterWrittenAt: this.lastFilterResult?.generatedAt ?? null,
          highlightedCount: allHighlightedDeduped.length,
          categoryCounts,
          categoryIcons,
          orbIcons,
          totalMatching: highlightedItems.length,
          highlightedItems,
          staticRules: inspection.staticRules
        });
      }

      if (req.method === 'GET' && pathname === '/api/catalog/bases') {
        const catalog = await this.catalogClient.getCatalog(false);
        const config = this.configManager.get();
        const itemRules = config.filter.itemRules ?? {};
        const groupParam = (url.searchParams.get('group') ?? '').trim().toLowerCase();
        const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
        const ruleFilter = (url.searchParams.get('ruleFilter') ?? 'all').trim().toLowerCase();
        const limit = Math.min(2000, Math.max(1, Number.parseInt(url.searchParams.get('limit') ?? '500', 10) || 500));

        const counts: Record<string, number> = {};
        const trackedGroups = ['weapon', 'armour', 'accessory', 'flask', 'jewel'];
        if (catalog) {
          let totalBases = 0;
          for (const gId of trackedGroups) {
            const cnt = catalog.baseTypesByGroup.get(gId)?.length ?? 0;
            counts[`base:${gId}`] = cnt;
            totalBases += cnt;
          }
          counts['base:all'] = totalBases;
        }

        if (!groupParam) {
          const bases = catalog ? Array.from(catalog.validBaseTypes).sort() : [];
          const ruNames: Record<string, string> = {};
          if (catalog) {
            for (const b of bases) {
              const ru = catalog.ruBaseTypes.get(b.toLowerCase());
              if (ru) ruNames[b] = ru;
            }
            const snapshotForRu = this.snapshot ?? (await this.market.getCachedSnapshot(config.league));
            if (snapshotForRu) {
              for (const it of snapshotForRu.items) {
                if (it.ruName && !(it.name in ruNames)) {
                  ruNames[it.name] = it.ruName;
                }
              }
            }
          }
          return sendJson(res, 200, {
            bases,
            ruNames,
            counts
          });
        }

        const effectiveLists = resolveEffectiveBaseLists(config.filter.baseLists);
        const curatedSet = new Set<string>([
          ...effectiveLists.weapons,
          ...effectiveLists.armour,
          ...effectiveLists.rings,
          ...effectiveLists.amuletsBelts
        ]);

        const snapshot = this.snapshot ?? (await this.market.getCachedSnapshot(config.league));
        const uniquePriceByBase = new Map<
          string,
          { name: string; ruName?: string; exaltedValue: number; divineValue: number; chaosValue: number }
        >();
        if (snapshot) {
          for (const item of snapshot.items) {
            if (item.itemKind !== 'unique') continue;
            const key = item.baseType.trim().toLowerCase();
            const prev = uniquePriceByBase.get(key);
            if (!prev || item.exaltedValue > prev.exaltedValue) {
              uniquePriceByBase.set(key, {
                name: item.name,
                ruName: item.ruName,
                exaltedValue: item.exaltedValue,
                divineValue: item.divineValue,
                chaosValue: item.chaosValue
              });
            }
          }
        }

        const cachedBasePrices = await this.trade2.getAllCachedBasePrices();
        const defaultIlvl = config.filter.gearRules?.minGearItemLevel ?? 81;

        const sourceGroups =
          groupParam === 'all'
            ? trackedGroups
            : trackedGroups.includes(groupParam)
              ? [groupParam]
              : [];

        const rows: Array<{
          baseType: string;
          ruName?: string;
          group: string;
          ruleKey: string;
          isCuratedGood: boolean;
          isRuneforged: boolean;
          itemRule: ItemOverrideRule | null;
          uniquePrice: { name: string; ruName?: string; exaltedValue: number; divineValue: number; chaosValue: number } | null;
          cachedPrice: {
            baseType: string;
            rarity: string;
            minIlvl: number;
            total: number;
            sampleCount: number;
            minExalted: number | null;
            medianExalted: number | null;
            tradeUrl: string;
            updatedAt: string;
          } | null;
          priceQueryIlvl: number;
        }> = [];

        if (catalog) {
          for (const gId of sourceGroups) {
            const list = catalog.baseTypesByGroup.get(gId) ?? [];
            for (const baseType of list) {
              const ruName = catalog.ruBaseTypes.get(baseType.toLowerCase());
              if (q) {
                const hay = `${baseType} ${ruName ?? ''}`.toLowerCase();
                if (!hay.includes(q)) continue;
              }
              const ruleKey = `base:${baseType}`;
              const itemRule = itemRules[ruleKey] ?? null;
              const isCuratedGood = curatedSet.has(baseType);
              if (ruleFilter === 'overridden' && !itemRule) continue;
              if (ruleFilter === 'hidden' && itemRule?.visibility !== 'hide') continue;
              if (ruleFilter === 'shown' && itemRule?.visibility !== 'show') continue;
              if (ruleFilter === 'custom_color' && !itemRule?.customStyle) continue;
              if (ruleFilter === 'curated' && !isCuratedGood) continue;

              const targetRarity = (itemRule?.rarity ?? 'normal').toLowerCase();
              const priceQueryIlvl =
                targetRarity === 'unique'
                  ? 0
                  : itemRule?.minItemLevel ?? (gId === 'flask' || gId === 'jewel' ? 0 : defaultIlvl);
              const priceKey = `${baseType.trim().toLowerCase()}|${targetRarity}|${priceQueryIlvl}`;
              const cachedPrice = cachedBasePrices.get(priceKey) ?? null;

              rows.push({
                baseType,
                ruName,
                group: gId,
                ruleKey,
                isCuratedGood,
                isRuneforged: /^rune(?:forged|mastered)\s+/i.test(baseType),
                itemRule,
                uniquePrice: uniquePriceByBase.get(baseType.trim().toLowerCase()) ?? null,
                cachedPrice,
                priceQueryIlvl
              });
            }
          }
        }

        // Show user-edited rules first, then curated good bases, then regular bases, then Runeforged
        rows.sort((a, b) => {
          const ae = a.itemRule ? 0 : 1;
          const be = b.itemRule ? 0 : 1;
          if (ae !== be) return ae - be;
          const ac = a.isCuratedGood ? 0 : 1;
          const bc = b.isCuratedGood ? 0 : 1;
          if (ac !== bc) return ac - bc;
          const ar = a.isRuneforged ? 1 : 0;
          const br = b.isRuneforged ? 1 : 0;
          if (ar !== br) return ar - br;
          return a.baseType.localeCompare(b.baseType);
        });

        return sendJson(res, 200, {
          group: groupParam,
          total: rows.length,
          counts,
          rates: snapshot?.rates ?? null,
          items: rows.slice(0, limit),
          bases: rows.slice(0, limit).map((r) => r.baseType)
        });
      }

      if (req.method === 'POST' && pathname === '/api/catalog/base-price') {
        const body = await readJsonBody<{
          baseType?: string;
          rarity?: string;
          minIlvl?: number;
          force?: boolean;
        }>(req);

        const baseType = (body.baseType ?? '').trim();
        if (!baseType) {
          return sendJson(res, 400, { error: 'baseType is required' });
        }
        const config = this.configManager.get();
        const snapshot = this.snapshot ?? (await this.market.getCachedSnapshot(config.league));
        const rates = snapshot?.rates ?? {
          divineInExalted: 350,
          divineInChaos: 50,
          chaosInExalted: 7
        };

        try {
          const quote = await this.trade2.searchBasePrice(
            config.league,
            baseType,
            {
              rarity: body.rarity ?? 'normal',
              minIlvl: typeof body.minIlvl === 'number' ? body.minIlvl : config.filter.gearRules?.minGearItemLevel ?? 81,
              force: Boolean(body.force)
            },
            rates,
            config.poeSessId
          );
          return sendJson(res, 200, { quote, rates });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          const isRateLimit = msg.includes('429');
          return sendJson(res, isRateLimit ? 429 : 502, {
            error: isRateLimit
              ? 'Лимит запросов Trade2 — подождите пару секунд и повторите'
              : `Ошибка запроса цены Trade2: ${msg}`
          });
        }
      }

      if (req.method === 'GET' && pathname === '/api/bases') {
        const config = this.configManager.get();
        const effective = resolveEffectiveBaseLists(config.filter.baseLists);
        return sendJson(res, 200, {
          defaults: DEFAULT_BASE_LISTS,
          overrides: config.filter.baseLists ?? {},
          effective: {
            rings: effective.rings,
            amuletsBelts: effective.amuletsBelts,
            weapons: effective.weapons,
            armour: effective.armour
          }
        });
      }

      if (req.method === 'POST' && pathname === '/api/filter/group-rule') {
        const body = await readJsonBody<{
          groupKey: FilterGroupKey;
          rule?: GroupRule | null;
          remove?: boolean;
          applyNow?: boolean;
        }>(req);

        if (!body.groupKey) {
          return sendJson(res, 400, { error: 'groupKey is required' });
        }

        const current = this.configManager.get();
        const nextGroupRules = { ...(current.filter.groupRules ?? {}) };
        const rule = body.rule;
        const isEmpty =
          body.remove ||
          !rule ||
          (rule.visibility === 'auto' && !rule.customStyle);

        if (isEmpty) {
          delete nextGroupRules[body.groupKey];
        } else {
          nextGroupRules[body.groupKey] = rule;
        }

        await this.configManager.update({
          filter: {
            ...current.filter,
            groupRules: nextGroupRules
          }
        });

        let filterResultSummary = undefined;
        if (body.applyNow && this.snapshot) {
          if (this.filterWriteTimer) {
            clearTimeout(this.filterWriteTimer);
            this.filterWriteTimer = null;
          }
          const resFilter = await generateAndWriteFilter(this.configManager.get(), this.snapshot);
          const { filterText: _omitted, ...summary } = resFilter;
          this.lastFilterResult = summary;
          filterResultSummary = summary;
          this.broadcast('filter-generated', summary);
        } else if (this.snapshot) {
          this.scheduleFilterRebuild();
        }

        return sendJson(res, 200, {
          config: this.configManager.getPublicConfig(),
          filterResult: filterResultSummary
        });
      }

      if (req.method === 'POST' && pathname === '/api/filter/item-rule') {
        const body = await readJsonBody<{
          rule: ItemOverrideRule;
          remove?: boolean;
          applyNow?: boolean;
        }>(req);

        const current = this.configManager.get();
        const nextRules = { ...(current.filter.itemRules ?? {}) };
        const rule = body.rule;
        if (!rule || !rule.key) {
          return sendJson(res, 400, { error: 'rule.key is required' });
        }

        const isEmptyRule =
          body.remove ||
          (rule.visibility === 'auto' &&
            !rule.customStyle &&
            !rule.tierOverride &&
            !rule.minPrice &&
            rule.minItemLevel === undefined &&
            rule.maxItemLevel === undefined &&
            rule.minAreaLevel === undefined &&
            rule.maxAreaLevel === undefined &&
            rule.minStackSize === undefined &&
            rule.minQuality === undefined &&
            rule.minSockets === undefined &&
            !rule.rarity);

        if (isEmptyRule) {
          delete nextRules[rule.key];
        } else {
          nextRules[rule.key] = rule;
        }

        await this.configManager.update({
          filter: {
            ...current.filter,
            itemRules: nextRules
          }
        });

        let filterResultSummary = undefined;
        if (body.applyNow && this.snapshot) {
          if (this.filterWriteTimer) {
            clearTimeout(this.filterWriteTimer);
            this.filterWriteTimer = null;
          }
          const resFilter = await generateAndWriteFilter(this.configManager.get(), this.snapshot);
          const { filterText: _omitted, ...summary } = resFilter;
          this.lastFilterResult = summary;
          filterResultSummary = summary;
          this.broadcast('filter-generated', summary);
        } else if (this.snapshot) {
          this.scheduleFilterRebuild();
        }

        return sendJson(res, 200, {
          config: this.configManager.getPublicConfig(),
          filterResult: filterResultSummary
        });
      }

      if (req.method === 'POST' && pathname === '/api/market/sync') {
        const body = await readJsonBody<{ forceRefresh?: boolean; generateFilter?: boolean }>(req);
        if (body.generateFilter === false) {
          const config = this.configManager.get();
          const snapshot = await this.market.getSnapshot(config.league, {
            forceRefresh: body.forceRefresh ?? true,
            cacheTtlMinutes: config.cacheTtlMinutes
          });
          this.snapshot = snapshot;
          return sendJson(res, 200, {
            snapshotSummary: {
              league: snapshot.league,
              updatedAt: snapshot.updatedAt,
              rates: snapshot.rates,
              itemCount: snapshot.items.length,
              sourcesStatus: snapshot.sourcesStatus
            }
          });
        }

        const result = await this.syncAndRebuildFilter(body.forceRefresh ?? true);
        const { filterText: _omitted, ...summary } = result.filterResult;
        return sendJson(res, 200, {
          snapshotSummary: {
            league: result.snapshot.league,
            updatedAt: result.snapshot.updatedAt,
            rates: result.snapshot.rates,
            itemCount: result.snapshot.items.length,
            sourcesStatus: result.snapshot.sourcesStatus
          },
          filterResult: summary
        });
      }

      if (req.method === 'POST' && pathname === '/api/filter/preview') {
        const config = this.configManager.get();
        const snapshot = this.snapshot ?? (await this.market.getSnapshot(config.league, {
          forceRefresh: false,
          cacheTtlMinutes: config.cacheTtlMinutes
        }));
        this.snapshot = snapshot;
        const built = buildMarketFilter(config, snapshot);
        return sendJson(res, 200, {
          filterText: built.filterText,
          stats: {
            totalMarketItems: snapshot.items.length,
            tierCounts: built.tierCounts,
            ambiguousUniqueBases: built.ambiguousUniques.length,
            blockCount: built.blockCount,
            validationErrors: built.validationErrors
          },
          ambiguousUniques: built.ambiguousUniques
        });
      }

      if (req.method === 'POST' && pathname === '/api/filter/generate') {
        const config = this.configManager.get();
        const snapshot = this.snapshot ?? (await this.market.getSnapshot(config.league, {
          forceRefresh: false,
          cacheTtlMinutes: config.cacheTtlMinutes
        }));
        this.snapshot = snapshot;
        const filterResult = await generateAndWriteFilter(config, snapshot);
        const { filterText, ...summary } = filterResult;
        this.lastFilterResult = summary;
        this.broadcast('filter-generated', summary);
        return sendJson(res, 200, {
          filterResult: summary,
          previewSnippet: filterText.slice(0, 12000)
        });
      }

      if (req.method === 'POST' && pathname === '/api/price-check') {
        const body = await readJsonBody<{ rawText: string }>(req);
        if (!body.rawText) {
          return sendJson(res, 400, { error: 'rawText is required' });
        }
        const checked = await this.evaluateWithMods(body.rawText, 'manual');
        if (!checked) {
          return sendJson(res, 400, {
            error: 'Текст не похож на скопированный предмет PoE 2 (ожидаются поля Item Class: и Rarity:).'
          });
        }
        return sendJson(res, 200, { result: checked });
      }

      if (req.method === 'POST' && pathname === '/api/trade/search') {
        const body = await readJsonBody<{
          rawText: string;
          statFilters: Array<{ id: string; min?: number; max?: number }>;
        }>(req);

        const parsed = parsePoeItemText(body.rawText ?? '');
        if (!parsed) {
          return sendJson(res, 400, { error: 'Invalid PoE 2 item text' });
        }

        const config = this.configManager.get();
        const filters = body.statFilters ?? [];
        const payload = this.trade2.buildQueryPayload(parsed, filters);
        const fallbackUrl = this.trade2.buildWebSearchUrl(config.league, payload);

        try {
          const searchResult = await this.trade2.searchLive(
            config.league,
            parsed,
            filters,
            config.poeSessId
          );
          return sendJson(res, 200, { ok: true, searchResult });
        } catch (err) {
          return sendJson(res, 200, {
            ok: false,
            error: String(err),
            fallbackTradeUrl: fallbackUrl
          });
        }
      }

      return sendJson(res, 404, { error: `Unknown API route: ${pathname}` });
    } catch (err) {
      return sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
    }
  }

  private async serveStatic(res: ServerResponse, pathname: string): Promise<void> {
    const webDir = path.resolve(process.cwd(), 'dist', 'web');
    const cleanPath = pathname === '/' ? '/index.html' : pathname;
    const resolved = path.resolve(webDir, `.${cleanPath}`);

    if (!resolved.startsWith(webDir)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    try {
      const data = await fs.readFile(resolved);
      const ext = path.extname(resolved);
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream' });
      res.end(data);
    } catch {
      try {
        const indexHtml = await fs.readFile(path.join(webDir, 'index.html'));
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(indexHtml);
      } catch {
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('PoE 2 Market Filter API is running. Run "npm run build:web" or "npm run dev:web" for UI.');
      }
    }
  }

  async start(): Promise<number> {
    await this.init();
    const port = this.configManager.get().port;

    this.server = http.createServer((req, res) => {
      const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);
      if (url.pathname.startsWith('/api/')) {
        void this.handleApi(req, res, url.pathname, url);
      } else {
        void this.serveStatic(res, url.pathname);
      }
    });

    await new Promise<void>((resolve) => {
      this.server!.listen(port, '127.0.0.1', () => resolve());
    });

    return port;
  }

  async stop(): Promise<void> {
    this.watcher.stop();
    if (this.syncTimer) {
      clearInterval(this.syncTimer);
      this.syncTimer = null;
    }
    if (this.filterWriteTimer) {
      clearTimeout(this.filterWriteTimer);
      this.filterWriteTimer = null;
    }
    for (const client of this.sseClients) {
      client.end();
    }
    this.sseClients.clear();
    if (this.server) {
      await new Promise<void>((resolve) => this.server!.close(() => resolve()));
      this.server = null;
    }
  }
}
