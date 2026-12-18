export interface ServiceWorkerOptions {
  basePath: string;
  version: string;
  kill: boolean;
}

const BASE_PATTERN = /^(\/[A-Za-z0-9._~-]+)*$/;

/** Substitutes build-time constants into the service-worker template. Pure; unit-tested. */
export function renderServiceWorker(template: string, options: ServiceWorkerOptions): string {
  const basePath = options.basePath.replace(/\/+$/, '');
  if (!BASE_PATTERN.test(basePath)) {
    throw new Error(`Invalid base path for service worker: "${options.basePath}"`);
  }
  if (!/^[a-f0-9]{6,64}$/.test(options.version)) {
    throw new Error(`Invalid service worker version: "${options.version}"`);
  }
  const replacements: Record<string, string> = {
    __SW_BASE_PATH__: JSON.stringify(basePath),
    __SW_VERSION__: JSON.stringify(options.version),
    __SW_KILL__: options.kill ? 'true' : 'false',
  };
  let output = template;
  for (const [token, value] of Object.entries(replacements)) {
    if (!output.includes(token)) {
      throw new Error(`Service worker template is missing token ${token}`);
    }
    output = output.split(token).join(value);
  }
  return output;
}
