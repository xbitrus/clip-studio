import { expect, it, vi } from 'vitest';
import { chatAboutClip } from './clip-chat';
vi.mock('@/server/config/ai', () => ({ AI_MODELS: { contentAnalysis: 'test-model' } }));

const assetId = '3a91c5a1-3d2a-4162-9e47-6d23ab7ee213';
const assets = { get: vi.fn().mockResolvedValue({ mediaType: 'video/mp4', durationMs: 10000 }) };
const input = {
  assetId,
  startMs: 1000,
  endMs: 2000,
  transcript: 'Hello there',
  messages: [{ role: 'user', content: 'Give me a hook' }],
};

it('refuses hosted mode before accessing a source or model', async () => {
  vi.stubEnv('NODE_ENV', 'production');
  const lookup = { get: vi.fn() };
  const generate = vi.fn();
  try {
    await expect(
      chatAboutClip(lookup as never, 'owner', input, { generate: generate as never })
    ).rejects.toThrow(/unavailable/);
    expect(lookup.get).not.toHaveBeenCalled();
    expect(generate).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllEnvs();
  }
});

it('checks ownership and sends a bounded, text-only context to the model', async () => {
  const generate = vi.fn().mockResolvedValue({ text: 'A hook' });
  const result = await chatAboutClip(assets as never, 'owner', input, {
    enabled: true,
    hasKey: true,
    generate: generate as never,
  });
  expect(assets.get).toHaveBeenCalledWith('owner', assetId);
  expect(generate.mock.calls[0][0].messages[0].content).toContain('Hello there');
  expect(result.reply).toBe('A hook');
});
it('rejects missing configuration, invalid ranges, and assistant-only input', async () => {
  await expect(
    chatAboutClip(assets as never, 'owner', input, { enabled: true, hasKey: false })
  ).rejects.toThrow(/API key/);
  await expect(
    chatAboutClip(
      assets as never,
      'owner',
      { ...input, endMs: 11000 },
      { enabled: true, hasKey: true }
    )
  ).rejects.toThrow();
  await expect(
    chatAboutClip(
      assets as never,
      'owner',
      { ...input, messages: [{ role: 'assistant', content: 'hello' }] },
      { enabled: true, hasKey: true }
    )
  ).rejects.toThrow(/valid message/);
});
it('sanitizes provider failures instead of leaking request credentials', async () => {
  const generate = vi.fn().mockRejectedValue(new Error('Authorization: secret-key'));
  await expect(
    chatAboutClip(assets as never, 'owner', input, {
      enabled: true,
      hasKey: true,
      generate: generate as never,
    })
  ).rejects.toThrow('Chat failed. Check your OpenAI API key and connection.');
});
