'use client';
import { useState } from 'react';
import type { CaptionCue } from '@workspace/video-project';
import { projectRequest } from '@/features/studio-projects/project-api';
import { formatTimecode } from '../lib/timecode';

type Clip = { id: string; startMs: number; endMs: number };
type Suggestion = { startMs: number; endMs: number; title: string; reason: string; score: number };

export function ClipSuggestions({
  assetId,
  cues,
  clips,
  available,
  onAdd,
}: {
  assetId: string;
  cues: CaptionCue[];
  clips: Clip[];
  available: boolean;
  onAdd: (startMs: number, endMs: number) => void;
}) {
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [clipId, setClipId] = useState('');
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const clip = clips.find((item) => item.id === clipId) ?? clips[0];
  async function request(action: 'clips' | 'caption') {
    if (!available || !cues.length || busy || (action === 'caption' && !clip)) return;
    setError('');
    setBusy(action);
    try {
      if (action === 'clips') {
        const result = await projectRequest<{ clips: Suggestion[] }>(
          '/api/studio/shorts/suggestions',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action, assetId, cues }),
          }
        );
        setSuggestions(result.clips);
      } else {
        const result = await projectRequest<{ caption: string }>('/api/studio/shorts/suggestions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action,
            assetId,
            cues,
            startMs: clip!.startMs,
            endMs: clip!.endMs,
          }),
        });
        setCaption(result.caption);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create suggestions.');
    } finally {
      setBusy('');
    }
  }
  return (
    <section className="clipper-panel clipper-suggestions" aria-label="AI suggestions">
      <div className="clipper-panel-heading">
        <h2>AI suggestions</h2>
        <span className="clipper-panel-chip">Discover</span>
      </div>
      <p>
        Suggestions send transcript text to OpenAI; API charges may apply. Review all suggestions
        before use.
      </p>
      {!available && <p>Add an OpenAI API key using OpenAI settings above to use suggestions.</p>}
      {!cues.length && <p>Transcribe the video to find clips or draft social captions.</p>}
      <button
        type="button"
        className="edit-button"
        disabled={!available || !cues.length || !!busy}
        onClick={() => void request('clips')}
      >
        {busy === 'clips' ? 'Finding clips…' : 'Find suggested clips'}
      </button>
      {suggestions.length > 0 && (
        <ul className="clipper-suggestion-list">
          {suggestions.map((item, index) => (
            <li key={index} className="clipper-suggestion">
              <strong>{item.title}</strong> · {formatTimecode(item.startMs)}–
              {formatTimecode(item.endMs)} · {item.score}/100
              <p>{item.reason}</p>
              <button
                type="button"
                className="edit-button"
                onClick={() => onAdd(item.startMs, item.endMs)}
              >
                Add suggested clip
              </button>
            </li>
          ))}
        </ul>
      )}
      <label>
        Clip for social caption
        <select
          value={clip?.id ?? ''}
          disabled={!clip || !!busy}
          onChange={(event) => {
            setClipId(event.target.value);
            setCaption('');
          }}
        >
          {clips.map((item, index) => (
            <option key={item.id} value={item.id}>
              Clip {index + 1}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className="edit-button"
        disabled={!available || !cues.length || !clip || !!busy}
        onClick={() => void request('caption')}
      >
        {busy === 'caption' ? 'Drafting…' : 'Suggest social caption'}
      </button>
      {caption && (
        <label>
          Social caption
          <textarea
            maxLength={2200}
            value={caption}
            onChange={(event) => setCaption(event.target.value)}
          />
        </label>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
