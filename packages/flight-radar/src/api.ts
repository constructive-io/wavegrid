import type { RadarState } from './model';

/** Browser-to-local-server transport only; no upstream credentials or calls. */
export async function requestRadar(body?: object, signal?: AbortSignal): Promise<RadarState> {
  // A control request may include the server's bounded eight-second feed fetch.
  const deadline = AbortSignal.timeout(body === undefined ? 3000 : 12_000);
  try {
    const response = await fetch('/api/radar', {
      method: body === undefined ? 'GET' : 'POST',
      cache: 'no-store',
      signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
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
    if (deadline.aborted && !signal?.aborted) throw new Error('Local radar request timed out');
    throw error;
  }
}
