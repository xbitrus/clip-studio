import { useId } from 'react';
import type { Scene } from '@workspace/video-project';
import type { CommandHandler } from '../lib/editor-commands';

export function NarrationEditor({ scene, onCommand }: { scene: Scene; onCommand: CommandHandler }) {
  const id = useId();
  return (
    <details className="edit-section">
      <summary>Scene script</summary>
      <div className="edit-field">
        <label htmlFor={id + '-headline'}>Headline</label>
        <textarea
          id={id + '-headline'}
          rows={2}
          value={scene.editorial?.headline ?? ''}
          onChange={(e) =>
            onCommand({ type: 'set-headline', sceneId: scene.id, text: e.target.value })
          }
        />
      </div>
      <div className="edit-field">
        <label htmlFor={id + '-text'}>Narration</label>
        <textarea
          id={id + '-text'}
          rows={4}
          value={scene.editorial?.narration ?? ''}
          onChange={(e) =>
            onCommand({ type: 'set-narration', sceneId: scene.id, text: e.target.value })
          }
        />
      </div>
      {scene.layers.some((l) => l.type === 'audio' && l.take?.stale) && (
        <p role="status" className="edit-note">
          Take update pending.
        </p>
      )}
      <button type="button" className="edit-button" disabled aria-describedby={id + '-voice'}>
        Request voice
      </button>
      <p className="edit-note" id={id + '-voice'}>
        The request will be available when the assistant is connected.
      </p>
    </details>
  );
}
