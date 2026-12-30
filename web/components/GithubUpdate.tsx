import React, { useEffect, useState } from 'react';
import { Github, RefreshCw } from 'lucide-react';

async function waitForRestart(previous: string) {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 600));
    try {
      const res = await fetch('/api/update/github/status', { cache: 'no-store', signal: AbortSignal.timeout(2500) });
      const status = await res.json();
      if (res.ok && status.instanceId && status.instanceId !== previous) return;
    } catch {
      // The port is unavailable briefly while the new server starts.
    }
  }
  throw new Error('Обновление установлено. Сервер не отвечает. Запустите npm start в папке проекта и обновите страницу.');
}

export const GithubUpdate: React.FC<{ busy: boolean }> = ({ busy }) => {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);

  useEffect(() => {
    const installed = sessionStorage.getItem('installedCommit');
    if (installed) {
      sessionStorage.removeItem('installedCommit');
      setMessage(`Программа обновлена до версии ${installed}.`);
    }
  }, []);

  async function update() {
    setPending(true);
    setError(false);
    setMessage('Проверяем GitHub. Если есть новая версия, программа установит её автоматически.');
    try {
      const res = await fetch('/api/update/github/apply', {
        method: 'POST', headers: { 'X-PoE2-Update': '1' }
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Не удалось установить обновление.');
      if (!result.updated) {
        setMessage(`${result.message} Версия ${result.currentCommit}.`);
        return;
      }
      setMessage(`Установлена версия ${result.currentCommit}. Сервер перезапускается…`);
      await waitForRestart(result.instanceId);
      sessionStorage.setItem('installedCommit', result.currentCommit);
      window.history.replaceState(null, '', '#settings');
      window.location.reload();
    } catch (err) {
      setError(true);
      setMessage(err instanceof TypeError ? 'Нет связи с локальным сервером. Проверьте, запущена ли программа.'
        : err instanceof Error ? err.message : 'Не удалось обновить программу.');
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="card" aria-labelledby="github-title">
      <div className="row-actions" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 id="github-title" style={{ marginBottom: 5 }}>
            <Github size={18} color="#f0c45e" /> Обновление программы
          </h2>
          <div className="muted">
            Сохраните настройки перед обновлением с GitHub. После установки страница перезагрузится.
          </div>
        </div>
        <button type="button" className="btn primary" disabled={busy || pending} onClick={() => void update()}>
          <RefreshCw size={15} className={pending ? 'spin' : ''} />
          {pending ? 'Обновление…' : 'Обновить'}
        </button>
      </div>
      <div role="status" aria-live="polite">
        {message && <div className={`alert ${error ? 'error' : 'info'}`} style={{ margin: '12px 0 0' }}>{message}</div>}
      </div>
    </section>
  );
};
