import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { clearLocalOpenAIKey, getLocalOpenAIKey, saveLocalOpenAIKey } from './local-openai-key';

let dir = '';
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'clipper-key-test-'));
  vi.stubEnv('STUDIO_DATA_DIR', dir);
  vi.stubEnv('OPENAI_API_KEY', '');
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});
it('stores the key privately, restores it across reads, and deletes it', async () => {
  expect(await getLocalOpenAIKey()).toBeUndefined();
  await saveLocalOpenAIKey('sk-test_123456789012345');
  const file = join(dir, '.env.openai.local');
  expect((await stat(file)).mode & 0o777).toBe(0o600);
  expect(await readFile(file, 'utf8')).toBe('OPENAI_API_KEY=sk-test_123456789012345\n');
  expect(await getLocalOpenAIKey()).toBe('sk-test_123456789012345');
  expect(await clearLocalOpenAIKey()).toBe(false);
});
it('rejects newline injection and leaves the existing key intact', async () => {
  await saveLocalOpenAIKey('sk-test_123456789012345');
  await expect(saveLocalOpenAIKey('sk-test_123456789012345\nOTHER=bad')).rejects.toThrow(/valid/);
  expect(await getLocalOpenAIKey()).toBe('sk-test_123456789012345');
});
it('returns environment fallback after a saved key is removed', async () => {
  vi.stubEnv('OPENAI_API_KEY', 'sk-env_123456789012345');
  await saveLocalOpenAIKey('sk-test_123456789012345');
  expect(await clearLocalOpenAIKey()).toBe(true);
  expect(await getLocalOpenAIKey()).toBe('sk-env_123456789012345');
});
