import { setTimeout as sleep } from 'node:timers/promises';

const RETRY_WAIT_MS = [250, 750];
const REQUEST_TIMEOUT_MS = 8_000;
const MAX_RETRY_AFTER_MS = 3_000;
const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504]);

function retryAfterMs(header) {
  if (!header) return 0;
  const ms = /^\d+$/.test(header)
    ? Number(header) * 1_000
    : Date.parse(header) - Date.now();
  return Number.isNaN(ms) ? 0 : Math.max(0, ms);
}

export async function readCmsResource({ baseUrl, key, resource, query = '' }) {
  const url = `${baseUrl}/rest/v1/${resource}${query ? `?${query}` : ''}`;
  for (let attempt = 0; ; attempt += 1) {
    let failure;
    let serverWait = 0;
    try {
      const response = await fetch(url, {
        headers: { apikey: key, Authorization: `Bearer ${key}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (response.ok) {
        const rows = await response.json();
        if (!Array.isArray(rows)) {
          throw new Error(`Supabase ${resource} returned a non-array JSON response`);
        }
        return rows;
      }
      serverWait = retryAfterMs(response.headers.get('retry-after'));
      // Do not keep the error body or include it in build logs.
      await response.body?.cancel().catch(() => {});
      failure = {
        retryable: RETRYABLE_STATUS.has(response.status),
        message: `HTTP ${response.status}`,
      };
    } catch (error) {
      if (!(error instanceof TypeError) && error?.name !== 'TimeoutError') throw error;
      failure = {
        retryable: true,
        message: error?.name === 'TimeoutError' ? 'request timed out' : 'network error',
      };
    }
    if (!failure.retryable || attempt >= RETRY_WAIT_MS.length || serverWait > MAX_RETRY_AFTER_MS) {
      throw new Error(`Supabase ${resource} failed: ${failure.message} (attempt ${attempt + 1})`);
    }
    await sleep(Math.max(RETRY_WAIT_MS[attempt], serverWait));
  }
}
