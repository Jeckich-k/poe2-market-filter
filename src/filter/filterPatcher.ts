import fs from 'node:fs/promises';
import path from 'node:path';
import type { AppConfig, FilterGenerationResult, MarketSnapshot } from '../config/types.js';
import { buildMarketFilter } from './filterGenerator.js';

const BEGIN_MARKER = '# === BEGIN POE2 MARKET SYNC ===';
const END_MARKER = '# === END POE2 MARKET SYNC ===';

/**
 * Strips any existing managed sync block and prepends a fresh override block.
 */
export function applyManagedPatch(existingText: string, overrideText: string): string {
  const escapedBegin = BEGIN_MARKER.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const escapedEnd = END_MARKER.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const stripRegex = new RegExp(`${escapedBegin}[\\s\\S]*?${escapedEnd}\\r?\\n*`, 'g');
  const cleaned = existingText.replace(stripRegex, '').trimStart();

  return [
    BEGIN_MARKER,
    `# Auto-updated by PoE 2 Market Filter at ${new Date().toISOString()}`,
    overrideText.trim(),
    END_MARKER,
    '',
    cleaned
  ].join('\n');
}

export function formatLocalDateTimeStamp(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}_${hh}-${mm}`;
}

async function cleanupOldDatedFilters(dir: string, baseName: string, keepFileName: string): Promise<void> {
  try {
    const entries = await fs.readdir(dir);
    const escapedBase = baseName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const datedRe = new RegExp(`^${escapedBase}_\\d{4}-\\d{2}-\\d{2}(?:_\\d{2}-\\d{2})?\\.filter$`, 'i');
    for (const entry of entries) {
      if (datedRe.test(entry) && entry.toLowerCase() !== keepFileName.toLowerCase()) {
        await fs.unlink(path.join(dir, entry)).catch(() => {});
      }
    }
  } catch {
    // Directory may not exist yet
  }
}

/**
 * Generates and writes the .filter file (standalone or patched over an existing filter),
 * optionally embedding the creation date and time (YYYY-MM-DD_HH-mm) in the filename.
 */
export async function generateAndWriteFilter(
  config: AppConfig,
  snapshot: MarketSnapshot
): Promise<FilterGenerationResult> {
  const built = buildMarketFilter(config, snapshot);
  const rawSafeName = (config.filter.filterName.replace(/[^a-z0-9_ -]/gi, '').trim() || 'PoE2MarketSync')
    .replace(/\.filter$/i, '')
    .replace(/_\d{4}-\d{2}-\d{2}(?:_\d{2}-\d{2})?$/, '');
  const appendDateTime = config.filter.appendDateTime !== false;
  const stamp = formatLocalDateTimeStamp();
  const fileName = appendDateTime ? `${rawSafeName}_${stamp}.filter` : `${rawSafeName}.filter`;

  const workspaceOutputDir = path.resolve(process.cwd(), 'output');
  const workspaceOutputPath = path.join(workspaceOutputDir, fileName);

  const targetDir = config.filter.outputDirectory
    ? path.resolve(config.filter.outputDirectory)
    : workspaceOutputDir;
  const targetPath = path.join(targetDir, fileName);

  let finalText = built.filterText;
  let backupPath: string | undefined;

  if (config.filter.mode === 'patch' && config.filter.patchSourcePath) {
    const sourcePath = path.resolve(config.filter.patchSourcePath);
    const existing = await fs.readFile(sourcePath, 'utf8');
    backupPath = `${sourcePath}.bak`;
    await fs.writeFile(backupPath, existing, 'utf8');
    finalText = applyManagedPatch(existing, built.overrideOnlyText);
  }

  await fs.mkdir(workspaceOutputDir, { recursive: true });
  if (appendDateTime) {
    await cleanupOldDatedFilters(workspaceOutputDir, rawSafeName, fileName);
  }
  await fs.writeFile(workspaceOutputPath, finalText, 'utf8');

  const rootOutputPath = path.resolve(process.cwd(), fileName);
  const writtenPaths = [workspaceOutputPath];

  if (path.resolve(rootOutputPath) !== path.resolve(workspaceOutputPath)) {
    if (appendDateTime) {
      await cleanupOldDatedFilters(process.cwd(), rawSafeName, fileName);
    }
    await fs.writeFile(rootOutputPath, finalText, 'utf8');
    writtenPaths.push(rootOutputPath);
  }

  if (
    path.resolve(targetPath) !== path.resolve(workspaceOutputPath) &&
    path.resolve(targetPath) !== path.resolve(rootOutputPath)
  ) {
    await fs.mkdir(targetDir, { recursive: true });
    if (appendDateTime) {
      await cleanupOldDatedFilters(targetDir, rawSafeName, fileName);
    }
    await fs.writeFile(targetPath, finalText, 'utf8');
    writtenPaths.push(targetPath);
  }

  return {
    writtenPaths,
    backupPath,
    generatedAt: new Date().toISOString(),
    filterText: finalText,
    stats: {
      totalMarketItems: snapshot.items.length,
      tierCounts: built.tierCounts,
      ambiguousUniqueBases: built.ambiguousUniques.length,
      blockCount: built.blockCount,
      validationErrors: built.validationErrors
    },
    ambiguousUniques: built.ambiguousUniques
  };
}
