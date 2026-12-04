'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from 'react';
import { z } from 'zod';

const entrySchema = z.object({
  id: z.string(),
  platform: z.enum(['Instagram', 'X']),
  title: z.string().min(1).max(120),
  text: z.string().min(1).max(2200),
  scheduledAt: z.string().datetime(),
});
type Entry = z.infer<typeof entrySchema>;
const storageKey = (ownerId: string) => `studio:local-schedule:v1:${ownerId}`;
const storageEvent = 'studio:local-schedule:changed';
const unreadableStorage = '{invalid local schedule';
function inputTime(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Locally saved post drafts. No publishing or notification service is connected. */
export function SchedulePanel({ ownerId }: { ownerId: string }) {
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<string>();
  const [platform, setPlatform] = useState<Entry['platform']>('Instagram');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [when, setWhen] = useState('');
  const [now, setNow] = useState(() => Date.now());

  const subscribe = useCallback((callback: () => void) => {
    window.addEventListener('storage', callback);
    window.addEventListener(storageEvent, callback);
    return () => {
      window.removeEventListener('storage', callback);
      window.removeEventListener(storageEvent, callback);
    };
  }, []);
  const getSnapshot = useCallback(() => {
    try {
      return localStorage.getItem(storageKey(ownerId)) ?? '[]';
    } catch {
      return unreadableStorage;
    }
  }, [ownerId]);
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, () => null);
  const saved = useMemo(() => {
    if (snapshot === null) return { entries: [] as Entry[], loaded: false, error: '' };
    try {
      const parsed = z.array(entrySchema).safeParse(JSON.parse(snapshot));
      if (!parsed.success) throw new Error('Invalid schedule');
      return { entries: parsed.data, loaded: true, error: '' };
    } catch {
      return {
        entries: [] as Entry[],
        loaded: false,
        error: 'Could not read saved drafts. Your existing data was not overwritten.',
      };
    }
  }, [snapshot]);
  const { entries, loaded } = saved;
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  function commit(next: Entry[]) {
    try {
      localStorage.setItem(storageKey(ownerId), JSON.stringify(next));
      window.dispatchEvent(new Event(storageEvent));
      setError('');
      return true;
    } catch {
      setError('Could not save drafts in this browser. Check browser storage and try again.');
      return false;
    }
  }
  function clearForm() {
    setEditing(undefined);
    setTitle('');
    setText('');
    setWhen('');
  }
  function save(event: FormEvent) {
    event.preventDefault();
    const date = new Date(when);
    if (
      !when ||
      Number.isNaN(date.getTime()) ||
      inputTime(date) !== when ||
      date.getTime() <= Date.now()
    ) {
      setError('Choose a valid future date and time in your local timezone.');
      return;
    }
    const entry = entrySchema.safeParse({
      id: editing ?? crypto.randomUUID(),
      platform,
      title: title.trim(),
      text: text.trim(),
      scheduledAt: date.toISOString(),
    });
    if (!entry.success) {
      setError('Add a clip name and post text.');
      return;
    }
    const next = [...entries.filter((item) => item.id !== editing), entry.data].sort((a, b) =>
      a.scheduledAt.localeCompare(b.scheduledAt)
    );
    if (commit(next)) {
      clearForm();
      setNow(Date.now());
    }
  }

  return (
    <section className="clipper-panel clipper-schedule" aria-labelledby="schedule-title">
      <div>
        <div className="clipper-panel-heading">
          <h2 id="schedule-title">Post planner</h2>
          <span className="clipper-panel-chip">Local drafts</span>
        </div>
        <p>
          Save a local plan for Instagram or X. This does not publish posts or send notifications.
        </p>
      </div>
      {(saved.error || error) && <p role="alert">{saved.error || error}</p>}
      <form className="clipper-panel-form" onSubmit={save}>
        <label className="grid gap-1">
          Clip name
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={120}
            required
          />
        </label>
        <label className="grid gap-1">
          Platform
          <select
            value={platform}
            onChange={(event) => setPlatform(event.target.value as Entry['platform'])}
          >
            <option>Instagram</option>
            <option>X</option>
          </select>
        </label>
        <label className="grid gap-1">
          Date and time (your local timezone)
          <input
            type="datetime-local"
            value={when}
            onChange={(event) => setWhen(event.target.value)}
            required
          />
        </label>
        <label className="grid gap-1">
          Post text
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={2200}
            required
          />
        </label>
        <button className="edit-button" type="submit" disabled={!loaded}>
          {editing ? 'Save changes' : 'Save plan'}
        </button>{' '}
        {editing && (
          <button className="edit-button" type="button" onClick={clearForm}>
            Cancel editing
          </button>
        )}
      </form>
      <p>Plans are saved in this browser on this device. No video is attached.</p>
      {entries.length === 0 ? (
        <p>No plans yet.</p>
      ) : (
        <ul className="clipper-schedule-list">
          {entries.map((entry) => (
            <li key={entry.id} className="clipper-schedule-entry">
              <p>
                <strong>{entry.title}</strong> · {entry.platform}
              </p>
              <p>
                <time dateTime={entry.scheduledAt}>
                  {new Date(entry.scheduledAt).toLocaleString()}
                </time>{' '}
                · {Date.parse(entry.scheduledAt) > now ? 'Upcoming' : 'Time passed'}
              </p>
              <p className="whitespace-pre-wrap">{entry.text}</p>
              <button
                className="edit-button"
                type="button"
                onClick={() => {
                  setEditing(entry.id);
                  setTitle(entry.title);
                  setText(entry.text);
                  setPlatform(entry.platform);
                  setWhen(inputTime(new Date(entry.scheduledAt)));
                }}
              >
                Edit
              </button>{' '}
              <button
                className="edit-button"
                type="button"
                onClick={() => {
                  if (
                    commit(entries.filter((item) => item.id !== entry.id)) &&
                    editing === entry.id
                  )
                    clearForm();
                }}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
