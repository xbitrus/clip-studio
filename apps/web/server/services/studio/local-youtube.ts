import { spawn } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { extractVideoId } from '@/features/video/lib/youtube';
import { ValidationError } from '@/server/lib/utils';
import { hostedTestMediaEnabled } from '@/server/auth/hosted-test';
import type { AssetService } from './asset-service';

// Metadata and final size checks complement the OS-enforced per-file limit on Unix.
const MAX_BYTES = 500 * 1024 * 1024;
const maxBytes = () => hostedTestMediaEnabled() ? 100 * 1024 * 1024 : MAX_BYTES;
const MAX_ERROR_BYTES = 16 * 1024;

/** Return only fixed messages: downloader output may contain private URLs or tokens. */
export function downloadFailureMessage(error: {
  stderr?: string;
  code?: number | string | null;
  signal?: NodeJS.Signals | null;
  timedOut?: boolean;
}): string {
  const detail = error.stderr ?? '';
  if (error.timedOut) return 'The download timed out. Try again or upload the original video.';
  if (
    error.code === 'ENOENT' ||
    error.code === 127 ||
    /(?:yt-dlp|ffmpeg|ffprobe).*(?:not found|no such file|is not installed)/i.test(detail)
  )
    return 'The video download tool or FFmpeg is unavailable. Check the local installation and try again.';
  if (
    error.signal === 'SIGXFSZ' ||
    /(?:larger than|max(?:imum)?[- ]?filesize|file too large|file size limit|no space left on device)/i.test(
      detail
    )
  )
    return 'The video is too large for the local download limit or there is not enough disk space. Try a smaller video or upload the original file.';
  if (
    /(?:sign in|log in|login required|cookies|age.?restrict|private video|members.only|subscriber.only|authentication|bot|confirm you.re not a bot|http error 401|http error 403)/i.test(
      detail
    )
  )
    return 'This video requires access or was blocked by the platform. Check that it is publicly available, or upload the original file.';
  if (
    /(?:requested format is not available|no video formats|no formats|unsupported url|video unavailable|has been removed|does not exist|not available)/i.test(
      detail
    )
  )
    return 'This video or a compatible download format is unavailable. Try another public video or upload the original file.';
  if (
    /(?:unable to download webpage|network is unreachable|connection (?:timed out|refused|reset)|temporary failure|name or service not known|could not resolve|ssl|certificate|http error 429)/i.test(
      detail
    )
  )
    return 'The video service could not be reached or is limiting requests. Check your connection and try again.';
  return 'Could not import this video. Try again or upload the original file.';
}

class DownloaderError extends Error {
  constructor(readonly diagnostic: Parameters<typeof downloadFailureMessage>[0]) {
    super('Downloader failed');
  }
}

/** Stop downloader and its FFmpeg children together on cancellation or timeout. */
function runDownloader(args: string[], signal?: AbortSignal): Promise<void> {
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const grouped = process.platform !== 'win32';
    // `ulimit` is set before exec, so the downloader and its FFmpeg children inherit
    // a kernel-enforced per-file ceiling. No user input is evaluated as shell code.
    // Using 1 KiB units is conservative for shells whose blocks are 512 bytes.
    const downloader = process.env.CLIP_STUDIO_YTDLP_PATH || 'yt-dlp';
    const command = grouped ? '/bin/sh' : downloader;
    const commandArgs = grouped
      ? [
          '-c',
          'ulimit -f "$1" || exit 125; shift; exec "$@"',
          'clip-studio',
          String(Math.floor(maxBytes() / 1024)),
          downloader,
          ...args,
        ]
      : args;
    const child = spawn(command, commandArgs, {
      detached: grouped,
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    let stderr = '';
    child.stderr?.on('data', (chunk: Buffer) => {
      // Keep only a bounded tail for classification; never return it to a client.
      stderr = (stderr + chunk.toString('utf8')).slice(-MAX_ERROR_BYTES);
    });
    let timedOut = false;
    const stop = () => {
      if (grouped && child.pid) {
        try {
          process.kill(-child.pid, 'SIGKILL');
          return;
        } catch {
          /* Already exited. */
        }
      }
      child.kill('SIGKILL');
    };
    const timeout = setTimeout(
      () => {
        timedOut = true;
        stop();
      },
      10 * 60 * 1000
    );
    const onAbort = () => stop();
    signal?.addEventListener('abort', onAbort, { once: true });
    if (signal?.aborted) onAbort();
    const cleanup = () => {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', onAbort);
    };
    child.on('error', (error) => {
      cleanup();
      reject(
        signal?.aborted
          ? signal.reason
          : new DownloaderError({ code: (error as NodeJS.ErrnoException).code, stderr })
      );
    });
    child.on('close', (code, exitSignal) => {
      cleanup();
      if (signal?.aborted) reject(signal.reason);
      else if (timedOut || code !== 0)
        reject(new DownloaderError({ code, signal: exitSignal, timedOut, stderr }));
      else resolve();
    });
  });
}

/** Only accept known video pages; never pass an arbitrary URL to the downloader. */
export function canonicalSource(input: string): { url: string; name: string } | null {
  const youtube = extractVideoId(input);
  if (youtube)
    return { url: `https://www.youtube.com/watch?v=${youtube}`, name: `youtube-${youtube}` };
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase();
  const status = /^\/([A-Za-z0-9_]{1,15})\/status\/(\d{1,22})\/?$/.exec(url.pathname);
  if (['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com'].includes(host) && status)
    return { url: `https://x.com/${status[1]}/status/${status[2]}`, name: `x-${status[2]}` };
  const vod = /^\/videos\/(\d{1,20})\/?$/.exec(url.pathname);
  if (['twitch.tv', 'www.twitch.tv'].includes(host) && vod)
    return { url: `https://www.twitch.tv/videos/${vod[1]}`, name: `twitch-${vod[1]}` };
  const clip = /^\/([A-Za-z0-9_]{1,25})\/clip\/([A-Za-z0-9_-]{1,128})\/?$/.exec(url.pathname);
  if (['twitch.tv', 'www.twitch.tv'].includes(host) && clip)
    return {
      url: `https://www.twitch.tv/${clip[1]}/clip/${clip[2]}`,
      name: `twitch-clip-${clip[2]}`,
    };
  const directClip = /^\/([A-Za-z0-9_-]{1,128})\/?$/.exec(url.pathname);
  if (host === 'clips.twitch.tv' && directClip)
    return {
      url: `https://clips.twitch.tv/${directClip[1]}`,
      name: `twitch-clip-${directClip[1]}`,
    };
  return null;
}

/** Import a supported public video in local mode without the Python processing service. */
export async function importLocalYouTube(
  assets: Pick<AssetService, 'ingest'>,
  owner: string,
  input: string,
  signal?: AbortSignal
) {
  signal?.throwIfAborted();
  const source = canonicalSource(input);
  if (!source)
    throw new ValidationError(
      'Enter a valid YouTube video, X post, Twitch VOD or Twitch clip link.'
    );
  const directory = await mkdtemp(join(tmpdir(), 'clip-studio-youtube-'));
  const path = join(directory, 'source.mp4');
  try {
    await runDownloader(
      [
        '--ignore-config',
        '--no-playlist',
        '--match-filters',
        '!is_live',
        '--no-progress',
        '--no-warnings',
        '--max-filesize',
        String(maxBytes()),
        ...(hostedTestMediaEnabled() ? ['--js-runtimes', 'node'] : []),
        '--format',
        'bestvideo[height<=1080][ext=mp4]+bestaudio[ext=m4a]/best[height<=1080][ext=mp4]',
        '--merge-output-format',
        'mp4',
        '--remux-video',
        'mp4',
        '--output',
        path,
        '--',
        source.url,
      ],
      signal
    );
    signal?.throwIfAborted();
    const info = await stat(path);
    if (!info.isFile() || info.size === 0 || info.size > maxBytes())
      throw new Error('Invalid downloaded media');
    return await assets.ingest(owner, {
      filename: `${source.name}.mp4`,
      mediaType: 'video/mp4',
      stream: createReadStream(path, { signal }),
    });
  } catch (error) {
    if (signal?.aborted) throw signal.reason;
    if (error instanceof DownloaderError)
      throw new ValidationError(downloadFailureMessage(error.diagnostic));
    throw new ValidationError(
      'Could not prepare the downloaded video. Check available disk space and try again.'
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
