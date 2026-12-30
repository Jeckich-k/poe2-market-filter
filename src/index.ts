import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Poe2FilterAppServer } from './server/appServer.js';

const restartCode = 75;

// Keep npm start attached to the same console while the server reloads its modules.
function launch(): void {
  const child = fork(fileURLToPath(import.meta.url));
  const stop = () => { if (child.connected) child.send('stop'); };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  child.once('exit', (code) => {
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
    if (code === restartCode) launch();
    else process.exitCode = code ?? 1;
  });
}

async function main(): Promise<void> {
  let stopping = false;
  const shutdown = async (code = 0): Promise<void> => {
    if (stopping) return;
    stopping = true;
    await app.stop();
    process.exit(code);
  };
  const app = new Poe2FilterAppServer(() => void shutdown(restartCode));
  const port = await app.start();
  console.log(`PoE 2 Market Filter & Price-Checker running at http://127.0.0.1:${port}`);
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
  process.on('disconnect', () => void shutdown());
  process.on('message', msg => { if (msg === 'stop') void shutdown(); });
}

if (!process.send) launch();
else main().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
