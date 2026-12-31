import fs from 'node:fs/promises';
import path from 'node:path';
import { MarketAggregator } from '../src/market/marketAggregator.js';
import { OfficialItemCatalogClient } from '../src/market/officialItemCatalog.js';
import { fetchPoe2ScoutLeagues } from '../src/market/poe2ScoutClient.js';
import { publishNinjaIcons } from '../src/market/pagesIcons.js';
import type { MarketSnapshot } from '../src/config/types.js';

function safeSlug(league: string): string {
  return league.replace(/[^a-z0-9_-]/gi, '_').toLowerCase();
}

async function copyIfExists(src: string, dest: string): Promise<boolean> {
  try {
    await fs.access(src);
    await fs.copyFile(src, dest);
    return true;
  } catch {
    return false;
  }
}

async function main(): Promise<void> {
  const rootDir = process.cwd();
  const dataDir = path.resolve(rootDir, 'data');
  const outDir = path.resolve(rootDir, 'web', 'public', 'data');

  await fs.rm(outDir, { recursive: true, force: true });
  await fs.mkdir(outDir, { recursive: true });

  const market = new MarketAggregator(dataDir);
  const catalogClient = new OfficialItemCatalogClient(dataDir);

  // 1. Discover leagues
  let leagues: string[] = [];
  let defaultLeague = '';
  try {
    const scoutLeagues = await fetchPoe2ScoutLeagues();
    const current = scoutLeagues.filter((l) => l.IsCurrent && l.Value).map((l) => l.Value);
    if (current.length > 0) {
      defaultLeague = current[0];
    }
    leagues = await market.listLeagues();
    if (!defaultLeague && leagues.length > 0) defaultLeague = leagues[0];
  } catch (err) {
    console.warn('[pages-data] Failed to fetch live leagues, falling back to cache:', err);
  }

  // Keep target list concise so Pages builds stay fast & small
  const targetLeagues: string[] = [];
  const pushUnique = (name: string) => {
    if (name && !targetLeagues.some((x) => x.toLowerCase() === name.toLowerCase())) {
      targetLeagues.push(name);
    }
  };
  if (defaultLeague) pushUnique(defaultLeague);
  for (const name of leagues) {
    if (targetLeagues.length >= 4) break;
    pushUnique(name);
  }
  if (targetLeagues.length === 0) {
    pushUnique('Conquerors of Wraeclast');
    pushUnique('Standard');
  }

  // 2. Export catalog
  await catalogClient.getCatalog(false).catch(() => null);
  const catalogCachePath = path.join(dataDir, 'cache', 'trade2-items.json');
  const hasCatalog = await copyIfExists(catalogCachePath, path.join(outDir, 'catalog.json'));
  console.log(`[pages-data] catalog.json: ${hasCatalog ? 'OK' : 'missing'}`);

  // 3. Export market snapshots for target leagues
  const snapshots = new Map<string, MarketSnapshot>();
  const manifestLeagues: Array<{
    name: string;
    file: string;
    updatedAt: string;
    itemCount: number;
  }> = [];

  for (const league of targetLeagues) {
    const slug = safeSlug(league);
    const fileName = `market-${slug}.json`;
    try {
      const snapshot = await market.getSnapshot(league, { forceRefresh: true, cacheTtlMinutes: 0 });
      snapshots.set(fileName, snapshot);
      manifestLeagues.push({
        name: snapshot.league,
        file: fileName,
        updatedAt: snapshot.updatedAt,
        itemCount: snapshot.items.length
      });
      console.log(`[pages-data] Exported ${league} (${snapshot.items.length} items) -> ${fileName}`);
    } catch (err) {
      console.warn(`[pages-data] Failed live snapshot for "${league}":`, err);
      const cached = await market.getCachedSnapshot(league);
      if (cached) {
        snapshots.set(fileName, cached);
        manifestLeagues.push({
          name: cached.league,
          file: fileName,
          updatedAt: cached.updatedAt,
          itemCount: cached.items.length
        });
        console.log(`[pages-data] Used cached ${league} (${cached.items.length} items) -> ${fileName}`);
      }
    }
  }

  // If offline and no target league matched, export any cached market-*.json present in data/cache
  if (manifestLeagues.length === 0) {
    try {
      const entries = await fs.readdir(path.join(dataDir, 'cache'));
      for (const entry of entries) {
        if (!/^market-.*\.json$/i.test(entry)) continue;
        const raw = await fs.readFile(path.join(dataDir, 'cache', entry), 'utf8');
        const snap = JSON.parse(raw) as MarketSnapshot;
        snapshots.set(entry, snap);
        manifestLeagues.push({
          name: snap.league,
          file: entry,
          updatedAt: snap.updatedAt,
          itemCount: Array.isArray(snap.items) ? snap.items.length : 0
        });
        console.log(`[pages-data] Exported local cache ${entry}`);
      }
    } catch {
      // no cache dir
    }
  }

  await publishNinjaIcons(
    [...snapshots.values()].flatMap(snapshot => snapshot.items),
    path.join(dataDir, 'cache', 'pages-icons'),
    outDir
  );
  for (const [file, snapshot] of snapshots) {
    await fs.writeFile(path.join(outDir, file), JSON.stringify(snapshot), 'utf8');
  }

  const finalLeagues = Array.from(
    new Set([...manifestLeagues.map((l) => l.name), ...leagues])
  );
  const resolvedDefaultLeague =
    manifestLeagues.find((l) => l.name.toLowerCase() === defaultLeague.toLowerCase())?.name ??
    manifestLeagues[0]?.name ??
    defaultLeague ??
    'Conquerors of Wraeclast';

  await fs.writeFile(
    path.join(outDir, 'leagues.json'),
    JSON.stringify({ leagues: finalLeagues }, null, 2),
    'utf8'
  );

  await fs.writeFile(
    path.join(outDir, 'manifest.json'),
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        defaultLeague: resolvedDefaultLeague,
        leagues: manifestLeagues
      },
      null,
      2
    ),
    'utf8'
  );

  console.log(`[pages-data] Done. Default league: ${resolvedDefaultLeague}, exported: ${manifestLeagues.length}`);
}

main().catch((err) => {
  console.error('[pages-data] Fatal error:', err);
  process.exit(1);
});
