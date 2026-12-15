import { useEffect, useState } from 'react';
import { deleteOperation, getActiveAccountKey, getOperations, setActiveAccountKey } from './offlineStore';
import { getOfflineSyncSummary, retryAllPendingOperations, retryFailedOperation } from './syncManager';
import './offline.css';

export default function OfflineStatus() {
  const [online, setOnline] = useState(navigator.onLine);
  const [pending, setPending] = useState(0);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [operations, setOperations] = useState<Awaited<ReturnType<typeof getOperations>>>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const refresh = async () => {
    try {
      const response = await fetch('/api/auth/me', { credentials: 'include' });
      if (response.ok) {
        const me = await response.json() as { user?: { id: number } | null };
        setActiveAccountKey(me.user ? `user:${me.user.id}` : 'anonymous');
      }
      const summary = await getOfflineSyncSummary();
      setPending(summary.pending);
      setLastSync(summary.lastSync);
      setOperations(summary.operations);
    } catch {
      // Keep the persisted account key and queued operations visible while offline.
      setActiveAccountKey(getActiveAccountKey());
      try {
        const summary = await getOfflineSyncSummary();
        setPending(summary.pending);
        setLastSync(summary.lastSync);
        setOperations(summary.operations);
      } catch {
        setPending(0);
      }
    }
  };

  useEffect(() => {
    void refresh();
    const handleOnline = () => { setOnline(true); void retryAllPendingOperations().finally(refresh); };
    const handleOffline = () => setOnline(false);
    const handleSync = () => void refresh();
    const handleQueued = () => {
      setNotice('Saved on this device. It will sync when you are online.');
      void refresh();
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('warbridge:offline-sync-updated', handleSync);
    window.addEventListener('warbridge:offline-operation-saved', handleQueued);
    const timer = window.setInterval(() => void refresh(), 30000);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('warbridge:offline-sync-updated', handleSync);
      window.removeEventListener('warbridge:offline-operation-saved', handleQueued);
      window.clearInterval(timer);
    };
  }, []);

  const manualSync = async () => {
    setBusy(true);
    try {
      await retryAllPendingOperations();
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const discard = async (id: string) => {
    await deleteOperation(id);
    await refresh();
  };

  return <div className="offline-status-root">
    <button type="button" className="offline-status-button" onClick={() => setOpen(value => !value)} aria-expanded={open}>
      <span className={online ? 'offline-dot online' : 'offline-dot'} />
      {online ? 'Online' : 'Offline'} · {pending} pending
    </button>
    {open && <section className="offline-panel" aria-label="Offline synchronization status">
      <div className="offline-panel-heading">
        <strong>Synchronization</strong>
        <button type="button" className="outline-button" disabled={busy || !online} onClick={() => void manualSync()}>{busy ? 'Syncing…' : 'Retry Sync'}</button>
      </div>
      {notice && <p className="offline-notice" role="status">{notice}</p>}
      <p>{pending} record(s) pending. Last successful sync: {lastSync ? new Date(lastSync).toLocaleString() : 'Never'}.</p>
      {operations.length === 0 ? <p className="offline-empty">No saved offline operations.</p> : <div className="offline-operation-list">
        {operations.map(operation => <article className="offline-operation" key={operation.id}>
          <div><strong>{operation.path}</strong><span className={`offline-state ${operation.status}`}>{operation.status}</span></div>
          <small>{new Date(operation.createdAt).toLocaleString()} · attempts: {operation.attempts}</small>
          {operation.lastError && <p>{operation.lastError}</p>}
          <div className="button-row">
            {operation.status !== 'submitted' && <button type="button" className="outline-button" disabled={!online || busy} onClick={() => void retryFailedOperation(operation.id)}>Retry</button>}
            {(operation.status === 'failed' || operation.status === 'conflict') && <button type="button" className="reject-button" onClick={() => void discard(operation.id)}>Discard</button>}
          </div>
        </article>)}
      </div>}
    </section>}
  </div>;
}
