import type { RadarState } from './model';

/** Browser-to-local-server transport only; no upstream credentials or calls. */
export async function requestRadar(body?: object, signal?: AbortSignal): Promise<RadarState> {
  // A control request may include the server's bounded eight-second feed fetch.
  const controller = new AbortController();
  const cancel = () => controller.abort();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, body === undefined ? 3000 : 12_000);
  if (signal?.aborted) cancel();
  else signal?.addEventListener('abort', cancel, { once: true });
  try {
    const response = await fetch('/api/radar', {
      method: body === undefined ? 'GET' : 'POST',
      cache: 'no-store',
      signal: controller.signal,
      ...(body === undefined ? {} : {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      })
    });
    const value = await response.json().catch(() => undefined);
    if (!response.ok) {
      throw new Error(typeof value?.error === 'string' ? value.error : `Local radar request failed (${response.status})`);
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error('Local radar server returned invalid JSON');
    }
    return value as RadarState;
  } catch (error) {
    if (timedOut && !signal?.aborted) throw new Error('Local radar request timed out');
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', cancel);
  }
}
