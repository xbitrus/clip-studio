import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { canonicalSource, downloadFailureMessage, importLocalYouTube } from './local-youtube';

const cleanups: string[] = [];
afterEach(async () => {
  vi.unstubAllEnvs();
  await Promise.all(cleanups.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

it('downloads only a canonical YouTube URL, ingests bytes and removes the temporary file', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'yt-test-'));
  cleanups.push(directory);
  const log = join(directory, 'args');
  const fake = join(directory, 'yt-dlp');
  await writeFile(
    fake,
    `#!/bin/sh\nprintf '%s\\n' "$@" > "$TEST_YT_ARGS"\nwhile [ "$#" -gt 0 ]; do\n  if [ "$1" = "--output" ]; then shift; out="$1"; fi\n  shift\ndone\nprintf 'video' > "$out"\n`
  );
  await chmod(fake, 0o700);
  vi.stubEnv('PATH', `${directory}:${process.env.PATH}`);
  vi.stubEnv('TEST_YT_ARGS', log);
  let source = '';
  const assets = {
    ingest: vi.fn(async (_owner, input) => {
      const chunks = [];
      for await (const chunk of input.stream) chunks.push(Buffer.from(chunk));
      source = Buffer.concat(chunks).toString();
      return { id: 'asset-id' } as never;
    }),
  };
  await importLocalYouTube(assets, 'owner', 'https://youtu.be/jNQXAC9IVRw?t=4');
  const args = await readFile(log, 'utf8');
  expect(args).toContain('https://www.youtube.com/watch?v=jNQXAC9IVRw');
  expect(args).toContain('--ignore-config');
  expect(args).not.toContain('t=4');
  expect(source).toBe('video');
  expect(assets.ingest).toHaveBeenCalledOnce();
  const output = args.split('\n')[args.split('\n').indexOf('--output') + 1]!;
  await expect(readFile(output)).rejects.toThrow();
});

it('rejects non-YouTube input before starting a downloader', async () => {
  const assets = { ingest: vi.fn() };
  await expect(
    importLocalYouTube(assets, 'owner', 'https://youtube.com.evil.test/watch?v=jNQXAC9IVRw')
  ).rejects.toThrow(/valid YouTube/);
  expect(assets.ingest).not.toHaveBeenCalled();
});

it('accepts only supported social video pages and strips tracking parameters', () => {
  expect(canonicalSource('https://x.com/user/status/123456789?ref=abc')?.url).toBe(
    'https://x.com/user/status/123456789'
  );
  expect(canonicalSource('https://www.twitch.tv/videos/987')?.url).toBe(
    'https://www.twitch.tv/videos/987'
  );
  expect(canonicalSource('https://clips.twitch.tv/FunnyClip')?.url).toBe(
    'https://clips.twitch.tv/FunnyClip'
  );
  expect(canonicalSource('https://twitch.tv/somechannel')).toBeNull();
  expect(canonicalSource('https://x.com.evil.test/user/status/123')).toBeNull();
  expect(canonicalSource('https://user:pass@x.com/user/status/123')).toBeNull();
  expect(canonicalSource('https://x.com:444/user/status/123')).toBeNull();
});

it('terminates an in-progress downloader on cancellation without importing a file', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'yt-cancel-test-'));
  cleanups.push(directory);
  const fake = join(directory, 'yt-dlp');
  const marker = join(directory, 'orphan-child-ran');
  await writeFile(
    fake,
    "#!/usr/bin/python3\nimport os,time\nif os.fork() == 0:\n time.sleep(1)\n open(os.environ['TEST_CHILD_MARKER'], 'w').write('orphan')\nelse:\n time.sleep(30)\n"
  );
  vi.stubEnv('TEST_CHILD_MARKER', marker);
  await chmod(fake, 0o700);
  vi.stubEnv('PATH', `${directory}:${process.env.PATH}`);
  const assets = { ingest: vi.fn() };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 200);
  try {
    await expect(
      importLocalYouTube(assets, 'owner', 'https://youtu.be/jNQXAC9IVRw', controller.signal)
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(assets.ingest).not.toHaveBeenCalled();
    await new Promise((resolve) => setTimeout(resolve, 1200));
    await expect(readFile(marker)).rejects.toThrow();
  } finally {
    clearTimeout(timer);
  }
});

it.skipIf(process.platform === 'win32')(
  'enforces the size ceiling in the operating system before download',
  async () => {
    const directory = await mkdtemp(join(tmpdir(), 'yt-size-test-'));
    cleanups.push(directory);
    const fake = join(directory, 'yt-dlp');
    const limitPath = join(directory, 'limit');
    await writeFile(
      fake,
      '#!/usr/bin/python3\nimport os,resource,sys\nsoft,hard=resource.getrlimit(resource.RLIMIT_FSIZE)\nopen(os.environ["TEST_LIMIT_PATH"], "w").write(str(soft))\nout=sys.argv[sys.argv.index("--output")+1]\nopen(out,"w").close()\nos.truncate(out,soft+1)\n'
    );
    await chmod(fake, 0o700);
    vi.stubEnv('PATH', `${directory}:${process.env.PATH}`);
    vi.stubEnv('TEST_LIMIT_PATH', limitPath);
    const assets = { ingest: vi.fn() };
    await expect(
      importLocalYouTube(assets, 'owner', 'https://youtu.be/jNQXAC9IVRw')
    ).rejects.toThrow(/too large|disk space/);
    expect(Number(await readFile(limitPath, 'utf8'))).toBeLessThanOrEqual(500 * 1024 * 1024);
    expect(assets.ingest).not.toHaveBeenCalled();
  }
);

it('reports useful categories without exposing downloader output or secrets', () => {
  expect(downloadFailureMessage({ code: 127 })).toMatch(/tool or FFmpeg is unavailable/);
  expect(downloadFailureMessage({ timedOut: true })).toMatch(/timed out/);
  expect(downloadFailureMessage({ stderr: 'ERROR: Requested format is not available' })).toMatch(
    /compatible download format/
  );
  expect(
    downloadFailureMessage({
      stderr: 'ERROR: Sign in to confirm you’re not a bot https://example.com/?token=secret',
    })
  ).toMatch(/requires access/);
  expect(
    downloadFailureMessage({ stderr: 'ERROR: Sign in https://example.com/?token=secret' })
  ).not.toContain('secret');
  expect(
    downloadFailureMessage({ stderr: 'ERROR: Unable to download webpage: connection reset' })
  ).toMatch(/could not be reached/);
  expect(downloadFailureMessage({ stderr: 'ERROR: File too large' })).toMatch(/too large/);
  expect(
    downloadFailureMessage({ stderr: 'unrecognized details containing secret' })
  ).not.toContain('secret');
});

it('turns a downloader access error into a safe message without exposing its URL', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'yt-error-test-'));
  cleanups.push(directory);
  const fake = join(directory, 'yt-dlp');
  await writeFile(
    fake,
    '#!/bin/sh\nprintf "%s\\n" "ERROR: Sign in required https://example.test/?token=secret" >&2\nexit 1\n'
  );
  await chmod(fake, 0o700);
  vi.stubEnv('PATH', `${directory}:${process.env.PATH}`);
  const assets = { ingest: vi.fn() };
  try {
    await importLocalYouTube(assets, 'owner', 'https://youtu.be/jNQXAC9IVRw');
    throw new Error('Expected the import to fail');
  } catch (error) {
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toMatch(/requires access/);
    expect((error as Error).message).not.toContain('secret');
  }
  expect(assets.ingest).not.toHaveBeenCalled();
});
