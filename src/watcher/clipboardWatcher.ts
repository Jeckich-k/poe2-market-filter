import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { EventEmitter } from 'node:events';

const WATCHER_SCRIPT = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class ClipSeq {
  [DllImport("user32.dll")]
  public static extern uint GetClipboardSequenceNumber();
}
"@
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$lastSeq = [ClipSeq]::GetClipboardSequenceNumber()
while ($true) {
  Start-Sleep -Milliseconds 400
  $seq = [ClipSeq]::GetClipboardSequenceNumber()
  if ($seq -ne $lastSeq) {
    $lastSeq = $seq
    $text = Get-Clipboard -Raw -ErrorAction SilentlyContinue
    if ($null -ne $text -and $text.Length -gt 0 -and ($text.Contains("Item Class:") -or $text.Contains("Класс предмета:"))) {
      $bytes = [System.Text.Encoding]::UTF8.GetBytes($text)
      $b64 = [Convert]::ToBase64String($bytes)
      [Console]::Out.WriteLine("CLIP:$b64")
      [Console]::Out.Flush()
    }
  }
}
`;

/**
 * Passively monitors Windows clipboard sequence changes for PoE 2 Ctrl+C item copies.
 */
export class WindowsClipboardWatcher extends EventEmitter {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private buffer = '';
  private running = false;

  isRunning(): boolean {
    return this.running;
  }

  start(): void {
    if (this.proc || process.platform !== 'win32') return;

    const encoded = Buffer.from(WATCHER_SCRIPT, 'utf16le').toString('base64');
    this.proc = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-STA', '-EncodedCommand', encoded],
      { windowsHide: true }
    );
    this.running = true;

    this.proc.stdout.on('data', (chunk: Buffer) => {
      this.buffer += chunk.toString('utf8');
      const lines = this.buffer.split(/\r?\n/);
      this.buffer = lines.pop() ?? '';

      for (const line of lines) {
        if (!line.startsWith('CLIP:')) continue;
        try {
          const b64 = line.slice(5).trim();
          const decoded = Buffer.from(b64, 'base64').toString('utf8');
          this.emit('item', decoded);
        } catch {
          // ignore malformed clipboard chunk
        }
      }
    });

    this.proc.stderr.on('data', (err: Buffer) => {
      const msg = err.toString('utf8').trim();
      if (msg) this.emit('error', new Error(msg));
    });

    this.proc.on('exit', () => {
      this.proc = null;
      this.running = false;
    });
  }

  stop(): void {
    if (!this.proc) return;
    this.proc.kill();
    this.proc = null;
    this.running = false;
  }
}
