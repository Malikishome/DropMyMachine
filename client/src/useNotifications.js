import { useCallback, useEffect, useRef, useState } from 'react';
import { hasNewUnread, markAllReadLocal, markReadLocal } from './notificationFormat.js';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';
const POLL_INTERVAL_MS = 30000;

export function useNotifications(authFetch, { onNewUnread } = {}) {
  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const stateRef = useRef(null);
  const inFlight = useRef(null);
  const refetchQueued = useRef(false);
  // Bumped on every local change so a response requested before it can be discarded.
  const mutations = useRef(0);
  const onNewUnreadRef = useRef(onNewUnread);

  useEffect(() => {
    onNewUnreadRef.current = onNewUnread;
  });

  // queue is for rollbacks: run once more after the fetch in flight instead of being dropped.
  const refresh = useCallback(async function run({ signal, queue = false } = {}) {
    if (inFlight.current) {
      if (queue) refetchQueued.current = true;
      return;
    }
    const token = {};
    inFlight.current = token;
    const startedAt = mutations.current;
    try {
      const res = await authFetch(`${API_URL}/api/notifications`, { signal });
      const data = await res.json();
      if (signal?.aborted) return;
      if (!res.ok) {
        setError(data.message || "Couldn't load your notifications");
        return;
      }
      if (startedAt !== mutations.current) return;
      const next = { notifications: data.notifications, unreadCount: data.unread_count };
      if (hasNewUnread(stateRef.current?.notifications ?? null, next.notifications)) {
        onNewUnreadRef.current?.();
      }
      stateRef.current = next;
      setState(next);
      setError(null);
    } catch (err) {
      if (signal?.aborted) return;
      console.error(err);
      setError("Couldn't reach the server. Please try again.");
    } finally {
      if (inFlight.current === token) {
        inFlight.current = null;
        if (!signal?.aborted) {
          setLoading(false);
          if (refetchQueued.current) {
            refetchQueued.current = false;
            run({ signal });
          }
        }
      }
    }
  }, [authFetch]);

  useEffect(() => {
    const controller = new AbortController();
    const pollIfVisible = () => {
      if (document.visibilityState === 'visible') refresh({ signal: controller.signal });
    };
    pollIfVisible();
    const timer = setInterval(pollIfVisible, POLL_INTERVAL_MS);
    document.addEventListener('visibilitychange', pollIfVisible);
    return () => {
      controller.abort();
      inFlight.current = null;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', pollIfVisible);
    };
  }, [refresh]);

  const applyLocal = useCallback((next) => {
    mutations.current += 1;
    stateRef.current = next;
    setState(next);
  }, []);

  const sendRead = useCallback(async (path) => {
    try {
      const res = await authFetch(`${API_URL}${path}`, { method: 'PUT' });
      if (!res.ok) throw new Error(`Request failed with status ${res.status}`);
    } catch (err) {
      console.error(err);
      refresh({ queue: true });
    }
  }, [authFetch, refresh]);

  // The optimistic update makes a repeat call a no-op, so spamming sends one request.
  const markRead = useCallback(async (id) => {
    const current = stateRef.current;
    if (!current) return;
    const next = markReadLocal(current, id);
    if (next === current) return;
    applyLocal(next);
    await sendRead(`/api/notifications/${id}/read`);
  }, [applyLocal, sendRead]);

  const markAllRead = useCallback(async () => {
    const current = stateRef.current;
    if (!current) return;
    const next = markAllReadLocal(current);
    if (next === current) return;
    applyLocal(next);
    await sendRead('/api/notifications/read-all');
  }, [applyLocal, sendRead]);

  const retry = useCallback(() => refresh(), [refresh]);

  return {
    notifications: state?.notifications ?? [],
    unreadCount: state?.unreadCount ?? 0,
    loaded: state !== null,
    loading,
    error,
    refresh: retry,
    markRead,
    markAllRead,
  };
}
