import { randomUUID } from 'node:crypto';
import { openAsBlob } from 'node:fs';
import type { ReadableStream } from 'node:stream/web';
import { AssetDescriptorSchema } from '@workspace/video-project';
import { ValidationError } from '@/server/lib/utils';
import { sourceCues } from '@/features/studio-shorts/lib/timing';
import type { ClipIntegrationService } from '../clip-integration-service';
import { OwnedClipInputSchema } from '@/server/types/clip-render';
import type { z } from 'zod';
import type { AssetService } from './asset-service';
import { measuredVideo } from './short-service';
import { isLocalMode } from '@/server/auth/local-mode';
import { hostedTestMediaEnabled } from '@/server/auth/hosted-test';
import { importLocalYouTube } from './local-youtube';
import { transcribeLocalSource } from './local-transcription';

export class ShortSourceService {
  constructor(
    private assets: Pick<AssetService, 'get' | 'resolveFile' | 'ingest'>,
    private python: Pick<
      ClipIntegrationService,
      'downloadYouTube' | 'transcribeSource' | 'cropSource' | 'openProcessedCrop'
    >
  ) {}
  async download(owner: string, url: string, signal?: AbortSignal) {
    if (isLocalMode() || hostedTestMediaEnabled()) {
      return AssetDescriptorSchema.strip().parse(
        await importLocalYouTube(this.assets, owner, url, signal)
      );
    }
    const { filename, mediaType, stream } = await this.python.downloadYouTube(
      { ownerId: owner, jobId: randomUUID() },
      url
    );
    const asset = await this.assets.ingest(owner, {
      filename,
      mediaType,
      stream: stream as ReadableStream<Uint8Array>,
    });
    return AssetDescriptorSchema.strip().parse(asset);
  }
  private async openSource(owner: string, asset: { id: string; mediaType: string }) {
    const path = await this.assets.resolveFile(owner, asset.id);
    const blob = await openAsBlob(path, { type: asset.mediaType });
    return new File([blob], 'source', { type: asset.mediaType });
  }
  async validateClip(owner: string, input: z.infer<typeof OwnedClipInputSchema>) {
    const asset = await this.assets.get(owner, input.sourceAssetId);
    if (input.endMs > measuredVideo(asset))
      throw new ValidationError('The range exceeds the measured video duration.');
    return asset;
  }
  async renderClip(
    owner: string,
    input: z.infer<typeof OwnedClipInputSchema>,
    jobId: string = randomUUID()
  ) {
    const source = await this.validateClip(owner, input);
    const context = { ownerId: owner, jobId, assetId: source.id };
    const result = await this.python.cropSource(
      context,
      await this.openSource(owner, source),
      input
    );
    const filename = /^output\/([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.mp4)$/.exec(
      result.output_path ?? ''
    )?.[1];
    if (
      !result.success ||
      !filename ||
      result.output_url !== '/output/' + filename ||
      result.start_time !== input.startMs / 1000 ||
      result.end_time !== input.endMs / 1000
    )
      throw Error('The processor did not confirm the requested crop.');
    const stream = await this.python.openProcessedCrop(context, filename);
    const derived = await this.assets.ingest(owner, {
      filename,
      mediaType: 'video/mp4',
      stream: stream as ReadableStream<Uint8Array>,
    });
    if (
      measuredVideo(derived) < input.endMs - input.startMs ||
      (source.hasAudio && !derived.hasAudio)
    )
      throw Error('El archivo procesado no cubre el intervalo o su audio.');
    return {
      success: true,
      output_url: '/api/studio/assets/' + derived.id,
      duration: result.duration,
      start_time: result.start_time,
      end_time: result.end_time,
      crop_dimensions: result.crop_dimensions,
      file_size: result.file_size,
      sourceAssetId: source.id,
      derivedAssetId: derived.id,
      sourceDurationMs: derived.durationMs,
    };
  }
  async transcribe(
    owner: string,
    assetId: string,
    language?: string,
    jobId: string = randomUUID(),
    signal?: AbortSignal
  ) {
    const asset = await this.assets.get(owner, assetId),
      duration = measuredVideo(asset);
    if (!asset.hasAudio) return { cues: [], language: null };
    if (isLocalMode())
      return transcribeLocalSource(
        await this.assets.resolveFile(owner, assetId),
        duration,
        language,
        signal
      );
    try {
      const result = await this.python.transcribeSource(
        { ownerId: owner, jobId, assetId },
        await this.openSource(owner, asset),
        language
      );
      return { cues: sourceCues(result.segments, duration), language: result.language ?? null };
    } catch {
      throw new ValidationError(
        'Could not transcribe the audio. Try again or create clips without captions.'
      );
    }
  }
}
