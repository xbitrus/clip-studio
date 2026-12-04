import { execFile as execFileCallback } from 'node:child_process';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { z } from 'zod';
import { ValidationError } from '@/server/lib/utils';
import { sourceCues } from '@/features/studio-shorts/lib/timing';
import { getLocalOpenAIKey } from './local-openai-key';

const execFile = promisify(execFileCallback);
const CHUNK_SECONDS = 600;
const MAX_UPLOAD_BYTES = 24_000_000;
const transcriptionSchema = z.object({
  language: z.string().optional(),
  segments: z.array(
    z.object({ start: z.number().finite(), end: z.number().finite(), text: z.string() })
  ),
});

/** Optional OpenAI-backed transcription for the local editor. Audio leaves the computer. */
export async function transcribeLocalSource(
  path: string,
  durationMs: number,
  language?: string,
  signal?: AbortSignal
) {
  signal?.throwIfAborted();
  const apiKey = await getLocalOpenAIKey();
  if (!apiKey)
    throw new ValidationError(
      'Add an OpenAI API key to enable transcription, or continue without captions.'
    );
  const directory = await mkdtemp(join(tmpdir(), 'video-wizard-audio-'));
  const segments: { id: number; start: number; end: number; text: string }[] = [];
  let detectedLanguage: string | null = null;
  try {
    for (let offset = 0; offset < durationMs / 1000; offset += CHUNK_SECONDS) {
      signal?.throwIfAborted();
      const pathToAudio = join(directory, 'audio.mp3');
      await execFile(
        'ffmpeg',
        [
          '-nostdin',
          '-hide_banner',
          '-loglevel',
          'error',
          '-y',
          '-ss',
          String(offset),
          '-i',
          path,
          '-t',
          String(Math.min(CHUNK_SECONDS, durationMs / 1000 - offset)),
          '-vn',
          '-ac',
          '1',
          '-ar',
          '16000',
          '-b:a',
          '48k',
          pathToAudio,
        ],
        { timeout: 5 * 60 * 1000, maxBuffer: 1024 * 1024, signal }
      );
      signal?.throwIfAborted();
      const size = (await stat(pathToAudio)).size;
      if (!size || size > MAX_UPLOAD_BYTES) throw new Error('Invalid audio size');
      const bytes = await readFile(pathToAudio, { signal });
      const form = new FormData();
      // whisper-1 is the legacy timestamped format; it is scheduled for retirement in 2027.
      form.set('model', 'whisper-1');
      form.set('response_format', 'verbose_json');
      form.append('timestamp_granularities[]', 'segment');
      form.set('file', new Blob([bytes], { type: 'audio/mpeg' }), 'audio.mp3');
      if (language && language !== 'auto') form.set('language', language);
      const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}` },
        body: form,
        signal: signal
          ? AbortSignal.any([signal, AbortSignal.timeout(5 * 60 * 1000)])
          : AbortSignal.timeout(5 * 60 * 1000),
        redirect: 'error',
      });
      if (!response.ok) throw new Error('Transcription request failed');
      signal?.throwIfAborted();
      const result = transcriptionSchema.parse(await response.json());
      signal?.throwIfAborted();
      detectedLanguage ??= result.language ?? null;
      for (const segment of result.segments) {
        if (segment.start < 0 || segment.end <= segment.start || segment.end > CHUNK_SECONDS + 1)
          continue;
        segments.push({
          id: segments.length,
          start: segment.start + offset,
          end: segment.end + offset,
          text: segment.text,
        });
      }
    }
    return { cues: sourceCues(segments, durationMs), language: detectedLanguage };
  } catch (error) {
    if (signal?.aborted) throw signal.reason;
    throw new ValidationError(
      'Transcription failed. Check your OpenAI API key and connection, or continue without captions.'
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
