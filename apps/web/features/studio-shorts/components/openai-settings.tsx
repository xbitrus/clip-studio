'use client';

import { useEffect, useState } from 'react';
import { projectRequest } from '@/features/studio-projects/project-api';

const endpoint = '/api/studio/local/openai';
type Status = { configured: boolean };

export function OpenAISettings({
  configured,
  onChange,
}: {
  configured: boolean;
  onChange: (configured: boolean) => void;
}) {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    void projectRequest<Status>(endpoint)
      .then((status) => {
        if (active) onChange(status.configured);
      })
      .catch(() => {
        if (active) setError('Could not check the OpenAI connection.');
      });
    return () => {
      active = false;
    };
  }, [onChange]);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!key.trim() || busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const status = await projectRequest<Status>(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: key.trim() }),
      });
      setKey('');
      onChange(status.configured);
      setMessage('Key saved on this computer.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the key.');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const status = await projectRequest<Status>(endpoint, { method: 'DELETE' });
      setKey('');
      onChange(status.configured);
      setMessage(
        status.configured
          ? 'Saved key removed. A key from the server environment is still configured.'
          : 'Saved key removed.'
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not remove the key.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <details
      className="clipper-settings"
      onToggle={(event) => {
        if (!event.currentTarget.open) setKey('');
      }}
    >
      <summary>OpenAI settings · {configured ? 'Key configured' : 'Not connected'}</summary>
      <p>
        The key is stored privately on this computer. Transcription sends audio to OpenAI;
        suggestions and chat send transcript text and prompts. Usage is billed to your OpenAI API
        account.
      </p>
      <p>The app never displays a saved key. Add or replace it below.</p>
      <form className="clipper-settings-form" onSubmit={save} autoComplete="off">
        <label>
          OpenAI API key
          <input
            type="password"
            value={key}
            onChange={(event) => setKey(event.target.value)}
            autoComplete="off"
            spellCheck={false}
            disabled={busy}
          />
        </label>
        <button type="submit" className="edit-button" disabled={!key.trim() || busy}>
          {busy ? 'Saving…' : 'Save key'}
        </button>
        {configured && (
          <button
            type="button"
            className="edit-button"
            disabled={busy}
            onClick={() => void remove()}
          >
            Remove saved key
          </button>
        )}
      </form>
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
