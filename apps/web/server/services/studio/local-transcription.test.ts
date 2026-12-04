import { execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { transcribeLocalSource } from './local-transcription';

const directories: string[] = [];
afterEach(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await Promise.all(
    directories.splice(0).map((path) => rm(path, { recursive: true, force: true }))
  );
});

it('extracts audio and converts API segment times to editable caption milliseconds', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'transcription-test-'));
  directories.push(directory);
  const path = join(directory, 'source.wav');
  execFileSync('ffmpeg', [
    '-hide_banner',
    '-loglevel',
    'error',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=440:duration=1',
    path,
  ]);
  vi.stubEnv('OPENAI_API_KEY', 'test-key');
  const fetcher = vi
    .fn()
    .mockResolvedValue(
      Response.json({ language: 'en', segments: [{ start: 0.25, end: 0.75, text: ' Hello' }] })
    );
  vi.stubGlobal('fetch', fetcher);
  const result = await transcribeLocalSource(path, 1000);
  expect(result.language).toBe('en');
  expect(result.cues).toMatchObject([{ startMs: 250, endMs: 750, text: 'Hello' }]);
  expect(fetcher).toHaveBeenCalledOnce();
  const [url, options] = fetcher.mock.calls[0]!;
  expect(url).toBe('https://api.openai.com/v1/audio/transcriptions');
  expect(options.body.get('response_format')).toBe('verbose_json');
  expect(options.body.get('timestamp_granularities[]')).toBe('segment');
});

it('reports missing configuration without uploading audio', async () => {
  vi.stubEnv('OPENAI_API_KEY', '');
  const fetcher = vi.fn();
  vi.stubGlobal('fetch', fetcher);
  await expect(transcribeLocalSource('/unused', 1000)).rejects.toThrow(/API key/);
  expect(fetcher).not.toHaveBeenCalled();
});

it('stops after a request is cancelled and does not upload later chunks', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'transcription-cancel-test-'));
  directories.push(directory);
  const path = join(directory, 'source.wav');
  execFileSync('ffmpeg', [
    '-hide_banner',
    '-loglevel',
    'error',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=440:duration=1',
    path,
  ]);
  vi.stubEnv('OPENAI_API_KEY', 'test-key');
  const controller = new AbortController();
  const fetcher = vi.fn().mockImplementation(async () => {
    controller.abort();
    return Response.json({ language: 'en', segments: [] });
  });
  vi.stubGlobal('fetch', fetcher);
  await expect(
    transcribeLocalSource(path, 601_000, undefined, controller.signal)
  ).rejects.toMatchObject({ name: 'AbortError' });
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it('stops audio extraction on cancellation before uploading', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'transcription-extract-cancel-'));
  directories.push(directory);
  const fake = join(directory, 'ffmpeg');
  const { writeFile, chmod } = await import('node:fs/promises');
  await writeFile(fake, '#!/usr/bin/python3\nimport time\ntime.sleep(30)\n');
  await chmod(fake, 0o700);
  vi.stubEnv('PATH', `${directory}:${process.env.PATH}`);
  vi.stubEnv('OPENAI_API_KEY', 'test-key');
  const fetcher = vi.fn();
  vi.stubGlobal('fetch', fetcher);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 200);
  try {
    await expect(
      transcribeLocalSource('/unused', 1000, undefined, controller.signal)
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetcher).not.toHaveBeenCalled();
  } finally {
    clearTimeout(timer);
  }
});
