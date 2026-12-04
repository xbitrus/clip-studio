import { describe, expect, it } from 'vitest';
import { localModeConfig, permitsLocalRequest } from './local-mode';

const env = {
  NODE_ENV: 'development' as const,
  VIDEO_WIZARD_LOCAL_MODE: '1',
  VIDEO_WIZARD_LOCAL_USER_ID: 'ab5ca81c-a641-4b0d-8a92-cd87a1bbbf1d',
  BETTER_AUTH_URL: 'http://app.video-wizard.localhost:3010',
};

describe('local-only mode', () => {
  it('requires an explicit development flag, a local origin, and an owner UUID', () => {
    expect(localModeConfig(env)).not.toBeNull();
    expect(localModeConfig({ ...env, NODE_ENV: 'production' })).toBeNull();
    expect(localModeConfig({ ...env, VIDEO_WIZARD_LOCAL_MODE: '0' })).toBeNull();
    expect(localModeConfig({ ...env, BETTER_AUTH_URL: 'https://example.com' })).toBeNull();
    expect(localModeConfig({ ...env, BETTER_AUTH_URL: 'http://localhost.evil.test' })).toBeNull();
    expect(localModeConfig({ ...env, VIDEO_WIZARD_LOCAL_USER_ID: 'invalid' })).toBeNull();
  });
  it('allows only the configured host and same-origin browser requests', () => {
    const config = localModeConfig(env)!;
    const host = { host: config.host };
    expect(permitsLocalRequest(new Headers(host), 'GET', config)).toBe(true);
    expect(
      permitsLocalRequest(new Headers({ ...host, origin: config.origin }), 'POST', config)
    ).toBe(true);
    expect(permitsLocalRequest(new Headers(host), 'POST', config)).toBe(false);
    expect(
      permitsLocalRequest(new Headers({ ...host, origin: 'https://evil.test' }), 'POST', config)
    ).toBe(false);
    expect(
      permitsLocalRequest(new Headers({ ...host, 'sec-fetch-site': 'cross-site' }), 'GET', config)
    ).toBe(false);
    expect(permitsLocalRequest(new Headers({ host: 'evil.test' }), 'GET', config)).toBe(false);
    expect(
      permitsLocalRequest(new Headers({ ...host, authorization: 'Bearer bad' }), 'GET', config)
    ).toBe(false);
  });
});
