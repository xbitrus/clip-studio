'use client';

import { useEffect, useRef, useState } from 'react';
import type { CaptionCue } from '@workspace/video-project';
import { projectRequest } from '@/features/studio-projects/project-api';

type Message = { role: 'user' | 'assistant'; content: string };
type Clip = { id: string; startMs: number; endMs: number };

export function ClipChat({
  assetId,
  clips,
  captions,
  available,
}: {
  assetId: string;
  clips: Clip[];
  captions: CaptionCue[];
  available: boolean;
}) {
  const [clipId, setClipId] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef<AbortController | null>(null);
  const clip = clips.find((item) => item.id === clipId) ?? clips[0];
  const context = JSON.stringify([assetId, clip?.id, clip?.startMs, clip?.endMs]);
  const [previousContext, setPreviousContext] = useState(context);
  if (previousContext !== context) {
    setPreviousContext(context);
    setMessages([]);
    setError('');
    setBusy(false);
  }
  useEffect(() => {
    return () => {
      pending.current?.abort();
      pending.current = null;
    };
  }, [assetId, clip?.id, clip?.startMs, clip?.endMs]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || !clip || busy || !available) return;
    const next: Message[] = [...messages, { role: 'user' as const, content }].slice(-12);
    const transcript = captions
      .filter((cue) => cue.startMs < clip.endMs && cue.endMs > clip.startMs)
      .map((cue) => cue.text)
      .join(' ')
      .slice(0, 12000);
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError('');
    try {
      const result = await projectRequest<{ reply: string }>('/api/studio/shorts/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          assetId,
          startMs: clip.startMs,
          endMs: clip.endMs,
          transcript,
          messages: next,
        }),
      });
      if (controller.signal.aborted) return;
      setMessages([...next, { role: 'assistant', content: result.reply }]);
      setDraft('');
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(
          cause instanceof Error ? cause.message : 'Could not get a reply. Please try again.'
        );
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <section aria-label="Chat about a clip" className="clipper-panel clipper-chat">
      <div className="clipper-panel-heading">
        <h2>Chat about a clip</h2>
        <span className="clipper-panel-chip">AI assistant</span>
      </div>
      <p>
        Ask for ideas, hooks, or editing advice. Your messages and the selected clip’s transcript
        are sent to OpenAI; API charges may apply. The assistant cannot see the video or edit it.
      </p>
      {!available && (
        <p role="status">Add an OpenAI API key using OpenAI settings above to use chat.</p>
      )}
      {clips.length > 0 ? (
        <label>
          Clip
          <select
            disabled={busy}
            value={clip?.id ?? ''}
            onChange={(event) => setClipId(event.target.value)}
          >
            {clips.map((item, index) => (
              <option key={item.id} value={item.id}>
                Clip {index + 1}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p>Enter a valid clip range to start.</p>
      )}
      <ol className="clipper-conversation" aria-label="Conversation" aria-live="polite">
        {messages.map((message, index) => (
          <li
            key={index}
            className={
              message.role === 'user' ? 'clipper-message clipper-message-user' : 'clipper-message'
            }
          >
            <strong>{message.role === 'user' ? 'You' : 'Assistant'}: </strong>
            {message.content}
          </li>
        ))}
      </ol>
      {error && <p role="alert">{error}</p>}
      <form className="clipper-panel-form" onSubmit={submit}>
        <label>
          Message
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={2000}
            disabled={!available || !clip || busy}
          />
        </label>
        <button
          className="edit-button"
          type="submit"
          disabled={!available || !clip || busy || !draft.trim()}
        >
          {busy ? 'Sending…' : 'Send message'}
        </button>
      </form>
    </section>
  );
}
