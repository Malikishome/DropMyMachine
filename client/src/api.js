export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

const NETWORK_ERROR = "Couldn't reach the server. Please try again.";

// An expired or revoked token can never recover on retry, so callers end the session.
export function createAuthFetch({ token, onUnauthorized, fetchImpl = fetch }) {
  return async (url, options = {}) => {
    const res = await fetchImpl(url, {
      ...options,
      headers: { ...options.headers, Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) onUnauthorized();
    return res;
  };
}

export async function loadResource(authFetch, path, { signal, fallback, onData, onError, onSettled }) {
  try {
    const res = await authFetch(`${API_URL}${path}`, { signal });
    const data = await res.json();
    if (signal?.aborted) return;
    if (!res.ok) {
      onError(data.message || fallback);
      return;
    }
    onData(data);
  } catch (err) {
    if (signal?.aborted) return;
    console.error(err);
    onError(NETWORK_ERROR);
  } finally {
    if (!signal?.aborted) onSettled();
  }
}

export async function sendRequest(authFetch, path, options) {
  let res;
  try {
    res = await authFetch(`${API_URL}${path}`, options);
  } catch (err) {
    console.error(err);
    throw new Error(NETWORK_ERROR, { cause: err });
  }
  const data = await res.json().catch(() => ({}));
  return { res, data };
}
