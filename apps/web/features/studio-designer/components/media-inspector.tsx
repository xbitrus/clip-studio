import { SelectField } from './select-field';
import type { AssetDescriptor, Layer } from '@workspace/video-project';
import { checkLayerRange, type CommandHandler, type LayerPatch } from '../lib/editor-commands';
import { NumberField } from './number-field';

type Media = Extract<Layer, { type: 'video' | 'image' | 'audio' }>;
export function MediaInspector({
  sceneId,
  layer,
  asset,
  onCommand,
}: {
  sceneId: string;
  layer: Media;
  asset?: AssetDescriptor | null;
  onCommand: CommandHandler;
}) {
  function patch(value: LayerPatch) {
    onCommand({ type: 'update-layer', sceneId, layerId: layer.id, patch: value });
  }
  return (
    <fieldset className="edit-section">
      <legend>Source</legend>
      <p className="edit-note" role="status">
        {asset
          ? asset.name + (asset.durationMs !== undefined ? ' · ' + asset.durationMs + ' ms' : '')
          : asset === null
            ? 'Asset unavailable.'
            : 'Loading asset…'}
      </p>
      {layer.type === 'video' && layer.playbackVariant && (
        <div className="edit-note">
          Processed clip · {layer.playbackVariant.sourceStartMs}–
          {layer.playbackVariant.sourceEndMs} ms
          <button
            type="button"
            className="edit-button"
            onClick={() => onCommand({ type: 'use-original-video', sceneId, layerId: layer.id })}
          >
            Use original video
          </button>
        </div>
      )}
      <div className="edit-grid">
        {'sourceInMs' in layer && (
          <>
            <NumberField
              label="Source in (ms)"
              value={layer.sourceInMs}
              disabled={asset?.durationMs === undefined}
              min={0}
              onCommit={(sourceInMs) => {
                const issue = checkLayerRange(layer, { sourceInMs }, asset?.durationMs);
                if (issue) return issue;
                patch({ sourceInMs });
              }}
            />
            <NumberField
              label="Source out (ms)"
              value={layer.sourceInMs + layer.endMs - layer.startMs}
              min={layer.sourceInMs + 1}
              max={asset?.durationMs}
              disabled={asset?.durationMs === undefined}
              onCommit={(sourceOut) => {
                const endMs = layer.startMs + sourceOut - layer.sourceInMs;
                const issue = checkLayerRange(layer, { endMs }, asset?.durationMs);
                if (issue) return issue;
                patch({ endMs, endAnchor: 'fixed' });
              }}
            />
            <NumberField
              label="Volume (%)"
              min={0}
              step="any"
              value={layer.volume * 100}
              onCommit={(value) => patch({ volume: value / 100 })}
            />
          </>
        )}
        {layer.type === 'video' && (
          <>
            <SelectField
              label="Framing"
              value={layer.fit}
              onChange={(e) => patch({ fit: e.target.value === 'cover' ? 'cover' : 'contain' })}
            >
              <option value="cover">Cover</option>
              <option value="contain">Contain</option>
            </SelectField>
            {(['x', 'y'] as const).map((axis) => (
              <NumberField
                key={axis}
                label={axis === 'x' ? 'Horizontal focus (%)' : 'Vertical focus (%)'}
                min={0}
                max={100}
                step="any"
                value={layer.focalPoint[axis] * 100}
                onCommit={(value) =>
                  patch({ focalPoint: { ...layer.focalPoint, [axis]: value / 100 } })
                }
              />
            ))}
          </>
        )}
      </div>
      {'sourceInMs' in layer &&
        asset?.durationMs !== undefined &&
        !!checkLayerRange(layer, {}, asset.durationMs) && (
          <p className="edit-note">
            The saved range exceeds the source.
            {asset.durationMs > 0 && (
              <button
                type="button"
                className="edit-button"
                onClick={() => {
                  const duration = asset.durationMs!;
                  const length = Math.min(duration, layer.endMs - layer.startMs);
                  patch({
                    sourceInMs: Math.min(layer.sourceInMs, duration - length),
                    endMs: layer.startMs + length,
                    endAnchor: 'fixed',
                  });
                }}
              >
                Fit range to source
              </button>
            )}
          </p>
        )}
    </fieldset>
  );
}
