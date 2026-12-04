import { z } from 'zod';

/** Explicit development-only mode. The dev server must also bind to loopback. */
export function localModeConfig(env: NodeJS.ProcessEnv = process.env) {
  if (env.NODE_ENV !== 'development' || env.VIDEO_WIZARD_LOCAL_MODE !== '1') return null;
  const userId = z.uuid().safeParse(env.VIDEO_WIZARD_LOCAL_USER_ID);
  if (!userId.success || !env.BETTER_AUTH_URL) return null;
  try {
    const url = new URL(env.BETTER_AUTH_URL);
    if (
      url.protocol !== 'http:' ||
      !['localhost', '127.0.0.1', 'app.video-wizard.localhost'].includes(url.hostname) ||
      url.username ||
      url.password ||
      url.pathname !== '/' ||
      url.search ||
      url.hash
    )
      return null;
    return { userId: userId.data, origin: url.origin, host: url.host };
  } catch {
    return null;
  }
}

export const isLocalMode = () => localModeConfig() !== null;

export function permitsLocalRequest(
  headers: Headers,
  method: string,
  config: NonNullable<ReturnType<typeof localModeConfig>>
) {
  if (headers.get('host') !== config.host || headers.has('authorization')) return false;
  const site = headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') return false;
  const origin = headers.get('origin');
  if (origin && origin !== config.origin) return false;
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase()) && origin !== config.origin)
    return false;
  return true;
}
