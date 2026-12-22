import { describe, expect, it, vi } from 'vitest';
import { createAuthFetch, loadResource, sendRequest } from '../src/api.js';

describe('createAuthFetch', () => {
  it('adds the bearer token and keeps other headers', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ status: 200 });
    const authFetch = createAuthFetch({ token: 't1', onUnauthorized: vi.fn(), fetchImpl });
    await authFetch('/x', { method: 'PUT', headers: { A: 'b' } });
    expect(fetchImpl).toHaveBeenCalledWith('/x', {
      method: 'PUT',
      headers: { A: 'b', Authorization: 'Bearer t1' },
    });
  });

  it('calls onUnauthorized on 401 only', async () => {
    const onUnauthorized = vi.fn();
    const fetchImpl = vi.fn().mockResolvedValueOnce({ status: 200 }).mockResolvedValueOnce({ status: 401 });
    const authFetch = createAuthFetch({ token: 't', onUnauthorized, fetchImpl });
    await authFetch('/a');
    expect(onUnauthorized).not.toHaveBeenCalled();
    await authFetch('/b');
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });
});

function handlers() {
  return { fallback: 'fb', onData: vi.fn(), onError: vi.fn(), onSettled: vi.fn() };
}

describe('loadResource', () => {
  it('passes data on success and settles', async () => {
    const h = handlers();
    const authFetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ a: 1 }) });
    await loadResource(authFetch, '/p', h);
    expect(h.onData).toHaveBeenCalledWith({ a: 1 });
    expect(h.onSettled).toHaveBeenCalled();
  });

  it('uses the server message, then the fallback', async () => {
    const h = handlers();
    const authFetch = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, json: async () => ({ message: 'nope' }) })
      .mockResolvedValueOnce({ ok: false, json: async () => ({}) });
    await loadResource(authFetch, '/p', h);
    await loadResource(authFetch, '/p', h);
    expect(h.onError).toHaveBeenNthCalledWith(1, 'nope');
    expect(h.onError).toHaveBeenNthCalledWith(2, 'fb');
  });

  it('reports a network error', async () => {
    const h = handlers();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await loadResource(vi.fn().mockRejectedValue(new Error('x')), '/p', h);
    expect(h.onError).toHaveBeenCalledWith("Couldn't reach the server. Please try again.");
    expect(h.onSettled).toHaveBeenCalled();
  });

  it('does nothing once aborted', async () => {
    const h = handlers();
    const controller = new AbortController();
    const authFetch = vi.fn().mockImplementation(async () => {
      controller.abort();
      return { ok: true, json: async () => ({}) };
    });
    await loadResource(authFetch, '/p', { ...h, signal: controller.signal });
    expect(h.onData).not.toHaveBeenCalled();
    expect(h.onSettled).not.toHaveBeenCalled();
  });
});

describe('sendRequest', () => {
  it('returns res and parsed data, tolerating a non-JSON body', async () => {
    const res = { ok: true, json: async () => { throw new Error('bad'); } };
    const out = await sendRequest(vi.fn().mockResolvedValue(res), '/p', {});
    expect(out).toEqual({ res, data: {} });
  });

  it('throws the network message on fetch failure', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(sendRequest(vi.fn().mockRejectedValue(new Error('x')), '/p', {})).rejects.toThrow(
      "Couldn't reach the server. Please try again.",
    );
  });
});
