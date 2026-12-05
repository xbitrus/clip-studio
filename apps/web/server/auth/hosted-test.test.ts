import { describe, expect, it } from 'vitest';
import { hostedTestMediaEnabled } from './hosted-test';

describe('hosted test media', () => {
  it('is opt-in and restricted to production', () => {
    expect(hostedTestMediaEnabled({ NODE_ENV: 'production' })).toBe(false);
    expect(hostedTestMediaEnabled({ NODE_ENV: 'development', CLIP_STUDIO_HOSTED_TEST: '1' })).toBe(
      false
    );
    expect(hostedTestMediaEnabled({ NODE_ENV: 'production', CLIP_STUDIO_HOSTED_TEST: '1' })).toBe(
      true
    );
  });
});
