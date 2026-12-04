import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { generateText } from 'ai';
import type { AssetService } from './asset-service';
import { suggestFromTranscript } from './clip-suggestions';

const assetId = '5d486fa6-9757-4c37-a95c-2e074f5aef01';
const cues = [
  { id: 'one', startMs: 1000, endMs: 2500, text: 'First thought.' },
  { id: 'two', startMs: 6000, endMs: 7500, text: 'Second thought.' },
];
const asset = { mediaType: 'video/mp4', durationMs: 10000 };
const assets = { get: vi.fn(async () => asset) } as unknown as Pick<AssetService, 'get'>;
const generate = (output: unknown) =>
  vi.fn(async () => ({ output })) as unknown as typeof generateText;

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('VIDEO_WIZARD_LOCAL_MODE', '1');
  vi.stubEnv('VIDEO_WIZARD_LOCAL_USER_ID', assetId);
  vi.stubEnv('BETTER_AUTH_URL', 'http://localhost:3010');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
describe('clip suggestions', () => {
  it('refuses hosted mode before accessing a source or model', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const model = generate({ clips: [] });
    await expect(
      suggestFromTranscript(assets, 'owner-a', { action: 'clips', assetId, cues }, undefined, model)
    ).rejects.toThrow(/only in local mode/);
    expect(assets.get).not.toHaveBeenCalled();
    expect(model).not.toHaveBeenCalled();
  });
  it('checks the owned source and filters ranges outside the measured duration', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'test-key');
    const model = generate({
      clips: [
        { startMs: 1000, endMs: 7500, title: 'A thought', reason: 'A complete idea', score: 75 },
        { startMs: 5000, endMs: 11000, title: 'Too long', reason: 'Outside the source', score: 80 },
      ],
    });
    const result = await suggestFromTranscript(
      assets,
      'owner-a',
      { action: 'clips', assetId, cues },
      undefined,
      model
    );
    expect(assets.get).toHaveBeenCalledWith('owner-a', assetId);
    expect(result).toEqual({
      clips: [
        { startMs: 1000, endMs: 7500, title: 'A thought', reason: 'A complete idea', score: 75 },
      ],
    });
  });
  it('sends only overlapping transcript text for a social caption', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'test-key');
    const model = generate({ caption: 'A post draft.' });
    expect(
      await suggestFromTranscript(
        assets,
        'owner-a',
        { action: 'caption', assetId, cues, startMs: 5000, endMs: 8000 },
        undefined,
        model
      )
    ).toEqual({ caption: 'A post draft.' });
    const input = vi.mocked(model).mock.calls[0]?.[0];
    expect(input?.prompt).toContain('Second thought.');
    expect(input?.prompt).not.toContain('First thought.');
  });
  it('gives an actionable error without a key and rejects invalid ranges', async () => {
    vi.stubEnv('OPENAI_API_KEY', '');
    await expect(
      suggestFromTranscript(assets, 'owner-a', { action: 'clips', assetId, cues })
    ).rejects.toThrow(/OpenAI API key/);
    await expect(
      suggestFromTranscript(assets, 'owner-a', {
        action: 'caption',
        assetId,
        cues,
        startMs: 9000,
        endMs: 12000,
      })
    ).rejects.toThrow(/valid clip range/);
  });
  it('does not leak provider errors that may contain credentials', async () => {
    const key = 'sk-test_123456789012345';
    vi.stubEnv('OPENAI_API_KEY', key);
    const provider = vi
      .fn()
      .mockRejectedValue(new Error(`authorization ${key}`)) as unknown as typeof generateText;
    await expect(
      suggestFromTranscript(
        assets,
        'owner-a',
        { action: 'clips', assetId, cues },
        undefined,
        provider
      )
    ).rejects.toThrow('AI suggestions failed. Check your OpenAI API key and connection.');
  });
});
