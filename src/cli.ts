import { ConfigManager } from './config/configManager.js';
import { generateAndWriteFilter } from './filter/filterPatcher.js';
import { MarketAggregator } from './market/marketAggregator.js';

async function main(): Promise<void> {
  const cmd = process.argv[2] ?? 'sync';
  const configManager = new ConfigManager();
  const config = await configManager.load();
  const market = new MarketAggregator();

  if (cmd === 'sync') {
    console.log(`Syncing PoE 2 market prices for league: "${config.league}"...`);
    const snapshot = await market.getSnapshot(config.league, {
      forceRefresh: true,
      cacheTtlMinutes: config.cacheTtlMinutes
    });
    const result = await generateAndWriteFilter(config, snapshot);
    console.log(`Rates: 1 Divine = ${snapshot.rates.divineInExalted.toFixed(1)} Exalted`);
    console.log(`Items indexed: ${snapshot.items.length}`);
    console.log(`Blocks generated: ${result.stats.blockCount}`);
    console.log(`Validation errors: ${result.stats.validationErrors.length}`);
    console.log(`Written .filter files:\n - ${result.writtenPaths.join('\n - ')}`);
    if (snapshot.sourcesStatus.warnings.length > 0) {
      console.warn('Warnings:', snapshot.sourcesStatus.warnings);
    }
    return;
  }

  console.error(`Unknown CLI command: ${cmd}. Supported: sync`);
  process.exit(1);
}

main().catch((err) => {
  console.error('CLI error:', err);
  process.exit(1);
});
