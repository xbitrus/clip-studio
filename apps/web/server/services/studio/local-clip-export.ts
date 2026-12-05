import { execFile } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { AssetDescriptorSchema } from '@workspace/video-project';
import { z } from 'zod';
import { ValidationError } from '@/server/lib/utils';
import { isLocalMode } from '@/server/auth/local-mode';
import { hostedTestMediaEnabled } from '@/server/auth/hosted-test';
import { makeOverlayTrack } from './local-overlay';
import type { AssetService } from './asset-service';
import { measuredVideo, validateShortRanges } from './short-service';

const run = promisify(execFile);
const inputSchema = z.strictObject({
  assetId: z.uuid(),
  startMs: z.number().int().nonnegative(),
  endMs: z.number().int().positive(),
  ratio: z.enum(['9:16', '16:9', '1:1', '4:5']),
  fit: z.enum(['cover', 'contain']),
  focalPoint: z
    .object({ x: z.number().finite().min(0).max(1), y: z.number().finite().min(0).max(1) })
    .strict()
    .optional(),
  overlays: z
    .object({
      captions: z
        .array(
          z.object({
            startMs: z.number().int().nonnegative(),
            endMs: z.number().int().nonnegative(),
            text: z.string().max(300),
          })
        )
        .max(100),
      name: z.string().max(100),
      title: z.string().max(100),
      credit: z.string().max(100),
      style: z
        .object({ size: z.enum(['small', 'medium', 'large']), color: z.enum(['white', 'yellow']) })
        .optional(),
    })
    .optional(),
});
const dimensions = {
  '9:16': [720, 1280],
  '16:9': [1280, 720],
  '1:1': [720, 720],
  '4:5': [720, 900],
} as const;

/** Export one source range locally without the separate composition renderer. */
export async function exportLocalClip(
  assets: Pick<AssetService, 'get' | 'resolveFile' | 'ingest'>,
  owner: string,
  input: unknown,
  signal?: AbortSignal
) {
  if (!isLocalMode() && !hostedTestMediaEnabled())
    throw new ValidationError('Clip export is unavailable.');
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) throw new ValidationError('Choose a valid clip range and format.');
  const {
    assetId,
    startMs,
    endMs,
    ratio,
    fit,
    overlays,
    focalPoint = { x: 0.5, y: 0.5 },
  } = parsed.data;
  if (hostedTestMediaEnabled() && endMs - startMs > 120_000)
    throw new ValidationError('Test exports are limited to two minutes.');
  const asset = await assets.get(owner, assetId);
  validateShortRanges([{ startMs, endMs }], measuredVideo(asset));
  const source = await assets.resolveFile(owner, assetId);
  const directory = await mkdtemp(join(tmpdir(), 'clip-studio-clip-'));
  const output = join(directory, 'clip.mp4');
  const [width, height] = dimensions[ratio];
  const filter =
    fit === 'cover'
      ? `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}:x='max(0,min(iw-ow,iw*${focalPoint.x}-ow/2))':y='max(0,min(ih-oh,ih*${focalPoint.y}-oh/2))',setsar=1`
      : `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,setsar=1`;
  try {
    if (
      overlays?.captions.some((cue) => cue.endMs <= cue.startMs || cue.endMs > measuredVideo(asset))
    )
      throw new ValidationError('Check caption times against the source video.');
    const activeCues = overlays?.captions
      .filter((cue) => cue.text.trim() && cue.startMs < endMs && cue.endMs > startMs)
      .sort((a, b) => a.startMs - b.startMs);
    if (activeCues?.some((cue, index) => index > 0 && cue.startMs < activeCues[index - 1]!.endMs))
      throw new ValidationError('Captions overlap. Adjust their times before exporting.');
    const track = overlays
      ? await makeOverlayTrack(directory, width, height, startMs, endMs, overlays)
      : undefined;
    await run(
      'ffmpeg',
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-nostdin',
        '-y',
        '-ss',
        String(startMs / 1000),
        '-i',
        source,
        ...(track ? ['-f', 'concat', '-safe', '0', '-i', track] : []),
        '-t',
        String((endMs - startMs) / 1000),
        '-map',
        '0:a:0?',
        ...(track
          ? [
              '-filter_complex',
              `[0:v]${filter}[base];[base][1:v]overlay=0:0:shortest=1[v]`,
              '-map',
              '[v]',
            ]
          : ['-vf', filter, '-map', '0:v:0']),
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        ...(hostedTestMediaEnabled() ? ['-threads', '1'] : []),
        '-crf',
        '22',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-movflags',
        '+faststart',
        output,
      ],
      { signal, timeout: 30 * 60 * 1000, maxBuffer: 1024 * 1024 }
    );
    const clip = await assets.ingest(owner, {
      filename: 'clip.mp4',
      mediaType: 'video/mp4',
      stream: createReadStream(output),
    });
    return AssetDescriptorSchema.strip().parse(clip);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
