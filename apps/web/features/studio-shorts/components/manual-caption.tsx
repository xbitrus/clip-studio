'use client';
import { useState } from 'react';
import { parseTimecode } from '../lib/timecode';

export function ManualCaption({
  duration,
  disabled,
  onAdd,
}: {
  duration: number;
  disabled: boolean;
  onAdd: (startMs: number, endMs: number, text: string) => void;
}) {
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const a = parseTimecode(start),
          b = parseTimecode(end),
          caption = text.trim();
        if (a === null || b === null || b <= a || b > duration || !caption) {
          setError('Enter caption text and a valid start and end within the source video.');
          return;
        }
        setError('');
        onAdd(a, b, caption);
        setStart('');
        setEnd('');
        setText('');
      }}
    >
      <h3>Add a caption manually</h3>
      <p>Use seconds or a timecode from the source video.</p>
      <label>
        Caption start
        <input value={start} onChange={(e) => setStart(e.target.value)} disabled={disabled} />
      </label>
      <label>
        Caption end
        <input value={end} onChange={(e) => setEnd(e.target.value)} disabled={disabled} />
      </label>
      <label>
        Caption text
        <textarea
          value={text}
          maxLength={300}
          onChange={(e) => setText(e.target.value)}
          disabled={disabled}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button type="submit" className="edit-button" disabled={disabled}>
        Add caption
      </button>
    </form>
  );
}
