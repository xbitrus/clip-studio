import {
  applyCommand,
  CaptionInputSchema,
  IdSchema,
  type ProjectRecord,
} from '@workspace/video-project';
import { z } from 'zod';
import { ValidationError } from '@/server/lib/utils';
import type { AssetService } from './asset-service';
import { ConflictError, type ProjectService } from './project-service';

const replacement = z.strictObject({
  baseRevision: IdSchema,
  sceneId: IdSchema,
  audioLayerId: IdSchema,
  assetId: IdSchema,
  captions: z.array(CaptionInputSchema).optional(),
});
export class AudioService {
  constructor(
    private readonly projects: ProjectService,
    private readonly assets: AssetService
  ) {}
  async replace(
    ownerId: string,
    projectId: string,
    input: unknown,
    observed?: { provider: string; spokenText: string }
  ): Promise<ProjectRecord> {
    const result = replacement.safeParse(input);
    if (!result.success)
      throw new ValidationError(
        'Check the revision, layers, and text and timing of each caption and word.'
      );
    const { baseRevision, sceneId, audioLayerId, assetId, captions } = result.data;
    const current = await this.projects.get(ownerId, projectId);
    if (current.revision !== baseRevision) throw new ConflictError(current);
    if (current.importContext?.narration?.playback === 'master')
      throw new ValidationError('Enable scene takes before replacing the narration.');
    const asset = await this.assets.get(ownerId, assetId);
    if (
      !asset.hasAudio ||
      !/^(audio|video)\//.test(asset.mediaType) ||
      !asset.durationMs ||
      asset.durationMs <= 0
    )
      throw new ValidationError('Select an asset with an audio track and measured duration.');
    const scene = current.document.scenes.find((s) => s.id === sceneId);
    const audio = scene?.layers.find((l) => l.id === audioLayerId);
    if (!scene || audio?.type !== 'audio')
      throw new ValidationError('Select an audio layer from this scene.');
    const durationMs = asset.durationMs;
    if (!Number.isSafeInteger(audio.startMs + durationMs))
      throw new ValidationError('The take ends outside the allowed range.');
    if (captions?.some((cue) => cue.endMs > durationMs))
      throw new ValidationError('Captions must fit within the measured take duration.');
    if (captions && new Set(captions.map((c) => c.id)).size !== captions.length)
      throw new ValidationError('Each caption needs a unique identifier.');
    let document = applyCommand(current.document, {
      type: 'replace-take',
      sceneId,
      layerId: audioLayerId,
      assetId,
      durationMs,
      provider: observed?.provider ?? 'upload',
      spokenText: observed?.spokenText ?? '',
    });
    if (captions) {
      const linked = scene.layers.filter(
        (l) => l.type === 'captions' && l.sourceAudioLayerId === audioLayerId
      );
      if (captions.length && !linked.length)
        throw new ValidationError(
          'Link a caption layer to this take before replacing it.'
        );
      for (const layer of linked) {
        const offset = audio.startMs - layer.startMs;
        const cues = captions.map((c) => ({
          ...c,
          startMs: c.startMs + offset,
          endMs: c.endMs + offset,
        }));
        if (cues.some((c) => c.startMs < 0))
          throw new ValidationError(
            'Some captions start before their layer. Move the linked layer earlier before replacing the take.'
          );
        document = applyCommand(document, {
          type: 'set-captions',
          sceneId,
          layerId: layer.id,
          cues,
        });
      }
    }
    return this.projects.save(ownerId, projectId, { baseRevision, document });
  }
}
