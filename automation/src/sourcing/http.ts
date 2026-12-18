/**
 * Small fetch helpers with retries (the local network intermittently fails DNS
 * lookups). Sends a generic User-Agent — never personal or project details.
 */

const USER_AGENT = 'studio-asset-pipeline/0.1 (+CC0 texture sourcing)';

export interface RetryOptions {
  attempts?: number;
  delayMs?: number;
  fetchImpl?: typeof fetch;
}

class PermanentHttpError extends Error {}

export async function fetchWithRetry(url: string, options: RetryOptions = {}): Promise<Response> {
  const { attempts = 6, delayMs = 1500, fetchImpl = fetch } = options;
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetchImpl(url, {
        headers: { 'User-Agent': USER_AGENT },
        redirect: 'follow',
      });
      if (response.ok) return response;
      if (response.status < 500 && response.status !== 429) {
        throw new PermanentHttpError(`HTTP ${response.status} for ${url}`);
      }
      lastError = new Error(`HTTP ${response.status} for ${url}`);
    } catch (error) {
      if (error instanceof PermanentHttpError) throw error;
      lastError = error;
    }
    if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, delayMs * attempt));
  }
  throw new Error(`Failed after ${attempts} attempts: ${url} (${String(lastError)})`);
}

export async function fetchJson<T>(url: string, options?: RetryOptions): Promise<T> {
  return (await (await fetchWithRetry(url, options)).json()) as T;
}

export async function fetchBytes(url: string, options?: RetryOptions): Promise<Uint8Array> {
  return new Uint8Array(await (await fetchWithRetry(url, options)).arrayBuffer());
}
