import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { AudioLayer, Scene } from '@workspace/video-project';
import { uploadEditorAsset } from '../hooks/use-editor-dependencies';
import type { AudioReplacement } from '../hooks/use-project-session';
import { readCaptionFile } from '../lib/caption-files';
import type { CommandHandler } from '../lib/editor-commands';
import { NumberField } from './number-field';

export function AudioInspector({
  scene,
  layer,
  onCommand,
  onReplace,
}: {
  scene: Scene;
  layer: AudioLayer;
  onCommand: CommandHandler;
  onReplace: (input: AudioReplacement) => Promise<void>;
}) {
  const id = useId(),
    upload = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false),
    [status, setStatus] = useState('');
  const [filenames, setFilenames] = useState({ audio: '', captions: '' });
  useLayoutEffect(() => () => upload.current?.abort(), []);
  async function submit(form: HTMLFormElement) {
    if (upload.current) return;
    const data = new FormData(form);
    const file = data.get('audio'),
      subtitles = data.get('captions');
    if (!(file instanceof File) || !file.size) {
      setStatus('Select an audio take.');
      return;
    }
    const controller = new AbortController();
    upload.current = controller;
    setBusy(true);
    setStatus('Measuring the take…');
    try {
      const captions =
        subtitles instanceof File && subtitles.size ? await readCaptionFile(subtitles) : undefined;
      const asset = await uploadEditorAsset(file, controller.signal);
      if (controller.signal.aborted) return;
      await onReplace({ sceneId: scene.id, audioLayerId: layer.id, assetId: asset.id, captions });
      if (!controller.signal.aborted) {
        form.reset();
        setFilenames({ audio: '', captions: '' });
        setStatus('Take replaced.');
      }
    } catch (error) {
      if (!controller.signal.aborted)
        setStatus(error instanceof Error ? error.message : 'Could not replace the take.');
    } finally {
      if (!controller.signal.aborted) setBusy(false);
      upload.current = null;
    }
  }
  return (
    <section className="edit-panel audio-inspector" aria-label="Voice take">
      <h2>Voice take</h2>
      <audio
        controls
        preload="metadata"
        aria-label="Listen to audio file"
        src={'/api/studio/assets/' + encodeURIComponent(layer.assetId)}
      />
      {layer.take && (
        <p className="edit-note">
          {layer.take.durationMs} ms ·{' '}
          {layer.take.stale ? 'Update pending' : 'Linked to narration'}
        </p>
      )}
      <NumberField
        label="Start of audio and linked captions (ms)"
        value={layer.startMs}
        min={0}
        onCommit={(startMs) => {
          const delta = startMs - layer.startMs;
          if (
            scene.layers.some(
              (l) =>
                l.type === 'captions' && l.sourceAudioLayerId === layer.id && l.startMs + delta < 0
            )
          )
            return 'A linked layer would start before the scene.';
          onCommand({ type: 'move-linked-audio', sceneId: scene.id, layerId: layer.id, startMs });
        }}
      />
      <form
        aria-label="Replace take"
        onSubmit={(e) => {
          e.preventDefault();
          void submit(e.currentTarget);
        }}
      >
        <fieldset className="edit-section" disabled={busy}>
          <legend>Replace take</legend>
          {(['audio', 'captions'] as const).map((name) => (
            <div key={name} className="edit-field">
              <label htmlFor={id + name}>
                {name === 'audio'
                  ? 'Audio or video file with speech'
                  : 'Take captions (SRT or VTT, optional)'}
              </label>
              <span className="edit-button edit-upload">
                {filenames[name] || 'Choose file'}
                <input
                  name={name}
                  id={id + name}
                  type="file"
                  required={name === 'audio'}
                  accept={name === 'audio' ? 'audio/*,video/*' : '.srt,.vtt'}
                  onChange={(e) => {
                    const filename = e.target.files?.[0]?.name ?? '';
                    setFilenames((previous) => ({ ...previous, [name]: filename }));
                  }}
                />
              </span>
            </div>
          ))}
          <p className="edit-note">
            Replacing links the file to the written narration. Attached caption times are measured from the start of the file.
          </p>
          <button className="edit-button" type="submit">
            Replace take
          </button>
        </fieldset>
      </form>
      <small role="status">{status}</small>
    </section>
  );
}
