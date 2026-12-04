import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { exportLocalClip } from './local-clip-export';
import type { AssetService } from './asset-service';

const owner = '4e70552f-eaa8-4c4e-a783-2d83abbd8993';
const assetId = 'cf1d2084-6e9f-4f11-a410-097afdb01f25';
afterEach(() => vi.unstubAllEnvs());
it('exports an owned source with timed captions, credit and audio', async () => {
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('VIDEO_WIZARD_LOCAL_MODE', '1');
  vi.stubEnv('VIDEO_WIZARD_LOCAL_USER_ID', owner);
  vi.stubEnv('BETTER_AUTH_URL', 'http://localhost:3010');
  const dir = await mkdtemp(join(tmpdir(), 'clip-test-'));
  const source = join(dir, 'source.mp4');
  const result = join(dir, 'output.mp4');
  try {
    execFileSync('ffmpeg', [
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'lavfi',
      '-i',
      'color=red:size=160x90:rate=25',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=440',
      '-t',
      '2',
      '-c:v',
      'libx264',
      '-c:a',
      'aac',
      '-y',
      source,
    ]);
    const record = {
      id: assetId,
      ownerId: owner,
      hash: 'a'.repeat(64),
      name: 'sample.mp4',
      mediaType: 'video/mp4',
      locator: 'sample',
      durationMs: 2000,
      hasAudio: true,
    };
    const assets = {
      get: vi.fn(async () => record),
      resolveFile: vi.fn(async () => source),
      ingest: vi.fn(async (_owner: string, input: { stream: AsyncIterable<Uint8Array> }) => {
        const chunks: Buffer[] = [];
        for await (const chunk of input.stream) chunks.push(Buffer.from(chunk));
        await writeFile(result, Buffer.concat(chunks));
        return record;
      }),
    } as unknown as Pick<AssetService, 'get' | 'resolveFile' | 'ingest'>;
    await exportLocalClip(assets, owner, {
      assetId,
      startMs: 200,
      endMs: 1700,
      ratio: '1:1',
      fit: 'cover',
      overlays: {
        captions: [{ startMs: 300, endMs: 1200, text: 'Hello & welcome' }],
        name: 'Speaker',
        title: '',
        credit: 'Source',
      },
    });
    expect((await readFile(result)).length).toBeGreaterThan(1000);
    const probe = JSON.parse(
      execFileSync(
        'ffprobe',
        ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', result],
        { encoding: 'utf8' }
      )
    );
    expect(
      probe.streams.find((stream: { codec_type: string }) => stream.codec_type === 'video')
    ).toMatchObject({ width: 720, height: 720 });
    expect(
      probe.streams.some((stream: { codec_type: string }) => stream.codec_type === 'audio')
    ).toBe(true);
    expect(Number(probe.format.duration)).toBeGreaterThan(1.4);
    await expect(
      exportLocalClip(assets, owner, {
        assetId,
        startMs: 0,
        endMs: 3000,
        ratio: '1:1',
        fit: 'cover',
      })
    ).rejects.toThrow();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}, 30000);

it('exports the part selected by the source-relative focal point and keeps contain centered', async () => {
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('VIDEO_WIZARD_LOCAL_MODE', '1');
  vi.stubEnv('VIDEO_WIZARD_LOCAL_USER_ID', owner);
  vi.stubEnv('BETTER_AUTH_URL', 'http://localhost:3010');
  const dir = await mkdtemp(join(tmpdir(), 'clip-crop-test-'));
  const source = join(dir, 'source.mp4');
  let count = 0;
  let latest = '';
  try {
    execFileSync('ffmpeg', [
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'lavfi',
      '-i',
      'color=red:size=320x360:rate=10',
      '-f',
      'lavfi',
      '-i',
      'color=blue:size=320x360:rate=10',
      '-filter_complex',
      '[0:v][1:v]hstack=inputs=2',
      '-t',
      '1',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-y',
      source,
    ]);
    const record = {
      id: assetId,
      ownerId: owner,
      hash: 'a'.repeat(64),
      name: 'sample.mp4',
      mediaType: 'video/mp4',
      locator: 'sample',
      durationMs: 1000,
      hasAudio: false,
    };
    const assets = {
      get: vi.fn(async () => record),
      resolveFile: vi.fn(async () => source),
      ingest: vi.fn(async (_owner: string, input: { stream: AsyncIterable<Uint8Array> }) => {
        const chunks: Buffer[] = [];
        for await (const chunk of input.stream) chunks.push(Buffer.from(chunk));
        latest = join(dir, `out-${++count}.mp4`);
        await writeFile(latest, Buffer.concat(chunks));
        return record;
      }),
    } as unknown as Pick<AssetService, 'get' | 'resolveFile' | 'ingest'>;
    const sample = () =>
      execFileSync('ffmpeg', [
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        latest,
        '-vf',
        'crop=2:2:360:640,format=rgb24',
        '-frames:v',
        '1',
        '-f',
        'rawvideo',
        'pipe:1',
      ]);
    const base = { assetId, startMs: 0, endMs: 1000, ratio: '9:16', fit: 'cover' };
    await exportLocalClip(assets, owner, { ...base, focalPoint: { x: 0, y: 0.5 } });
    const left = sample();
    expect(left[0]!).toBeGreaterThan(left[2]! + 100);
    await exportLocalClip(assets, owner, { ...base, focalPoint: { x: 1, y: 0.5 } });
    const right = sample();
    expect(right[2]!).toBeGreaterThan(right[0]! + 100);
    // Contain keeps the complete frame and therefore retains both colors regardless of selection.
    await exportLocalClip(assets, owner, { ...base, fit: 'contain', focalPoint: { x: 1, y: 0.5 } });
    const containLeft = execFileSync('ffmpeg', [
      '-hide_banner',
      '-loglevel',
      'error',
      '-i',
      latest,
      '-vf',
      'crop=2:2:100:640,format=rgb24',
      '-frames:v',
      '1',
      '-f',
      'rawvideo',
      'pipe:1',
    ]);
    expect(containLeft[0]!).toBeGreaterThan(containLeft[2]! + 100);
    // A portrait source has vertical, rather than horizontal, room to reframe.
    execFileSync('ffmpeg', [
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'lavfi',
      '-i',
      'color=red:size=360x320:rate=10',
      '-f',
      'lavfi',
      '-i',
      'color=blue:size=360x320:rate=10',
      '-filter_complex',
      '[0:v][1:v]vstack=inputs=2',
      '-t',
      '1',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-y',
      source,
    ]);
    const portrait = { ...base, ratio: '16:9' };
    const samplePortrait = () =>
      execFileSync('ffmpeg', [
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        latest,
        '-vf',
        'crop=2:2:640:360,format=rgb24',
        '-frames:v',
        '1',
        '-f',
        'rawvideo',
        'pipe:1',
      ]);
    await exportLocalClip(assets, owner, { ...portrait, focalPoint: { x: 0.5, y: 0 } });
    const top = samplePortrait();
    expect(top[0]!).toBeGreaterThan(top[2]! + 100);
    await exportLocalClip(assets, owner, { ...portrait, focalPoint: { x: 0.5, y: 1 } });
    const bottom = samplePortrait();
    expect(bottom[2]!).toBeGreaterThan(bottom[0]! + 100);
    await expect(
      exportLocalClip(assets, owner, { ...base, focalPoint: { x: 1.1, y: 0 } })
    ).rejects.toThrow('Choose a valid clip range and format.');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}, 30000);
