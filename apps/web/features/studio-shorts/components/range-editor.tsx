'use client';
import { useEffect, useState } from 'react';
import { LibraryPreview } from '@/features/studio-libraries/components/library-preview';
import { ShortAssistant } from './short-assistant';
import { Download, Play, Plus, Trash2 } from 'lucide-react';
import type { EngineId } from '@workspace/video-project';
import { keyOf, pin, useLibrary } from '@/features/studio-libraries/hooks/use-library';
import {
  ASPECT_RATIO_OPTIONS,
  getDimensions,
  type AspectRatio,
} from '@/features/video/lib/aspect-ratios';
import { readRangeSettings, writeDraft, type ShortsHandoff } from '../lib/batch-draft';
import { fitsShort } from '../lib/template';
import { formatTimecode, parseTimecode } from '../lib/timecode';
import type { useShorts } from '../hooks/use-shorts';
import { ClipChat } from './clip-chat';
import { ClipSuggestions } from './clip-suggestions';
type RangeRow = { id: string; start: string; end: string };
function row(start: number, end: number): RangeRow {
  return { id: crypto.randomUUID(), start: formatTimecode(start), end: formatTimecode(end) };
}
function legacyMilliseconds(value: string): string {
  const ms = Number(value);
  if (
    /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value) &&
    Number.isSafeInteger(ms) &&
    ms >= 0
  )
    return formatTimecode(ms);
  // Keep invalid legacy input visible. A value like "1.5" was invalid as integer
  // milliseconds but would otherwise become valid seconds after migration.
  return parseTimecode(value) === null ? value : `${value} ms`;
}
export function RangeEditor({
  sourceId,
  captions,
  duration,
  position,
  create,
  busy,
  storageKey,
  suggestions,
  onPreview,
  onExport,
  chatAvailable = false,
  onLayoutChange,
}: {
  sourceId?: string;
  captions?: import('@workspace/video-project').CaptionCue[];
  duration: number;
  position: () => number;
  create: ReturnType<typeof useShorts>['create'];
  busy: boolean;
  storageKey?: string;
  suggestions?: ShortsHandoff['ranges'];
  onPreview?: (startMs: number, endMs: number) => void;
  onExport?: (startMs: number, endMs: number, ratio: AspectRatio, fit: 'cover' | 'contain') => void;
  chatAvailable?: boolean;
  onLayoutChange?: (ratio: AspectRatio, fit: 'cover' | 'contain') => void;
}) {
  const [saved] = useState(() =>
    storageKey && !suggestions && typeof window !== 'undefined'
      ? readRangeSettings(storageKey)
      : undefined
  );
  const [rows, setRows] = useState<RangeRow[]>(() =>
    suggestions
      ? suggestions.map((range) => row(Number(range.start), Number(range.end)))
      : (saved?.rows.map((r) =>
          saved.timeFormat === 'timecode'
            ? r
            : { ...r, start: legacyMilliseconds(r.start), end: legacyMilliseconds(r.end) }
        ) ?? [row(0, duration)])
  );
  const [engine, setEngine] = useState<EngineId>(saved?.engine ?? 'remotion'),
    [ratio, setRatio] = useState<AspectRatio>(saved?.ratio ?? '9:16');
  const [fit, setFit] = useState<'cover' | 'contain'>(saved?.fit ?? 'cover'),
    [template, setTemplate] = useState(saved?.template ?? '');
  const [storageFailed, setStorageFailed] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  useEffect(() => {
    onLayoutChange?.(ratio, fit);
  }, [ratio, fit, onLayoutChange]);
  useEffect(() => {
    if (!storageKey) return;
    const failed = !writeDraft(localStorage, storageKey, {
      rows,
      timeFormat: 'timecode',
      engine,
      ratio,
      fit,
      template,
    });
    const feedback = window.setTimeout(() => setStorageFailed(failed), 0);
    return () => window.clearTimeout(feedback);
  }, [storageKey, rows, engine, ratio, fit, template]);
  const canvas = { ...getDimensions(ratio), fps: 30 },
    library = useLibrary('template', engine);
  const available = library.entries.filter(
    (e) =>
      e.kind === 'template' &&
      e.structure &&
      !Object.values(e.manifest.props).some((p) => p.required) &&
      fitsShort(
        e.structure,
        canvas,
        rows.map((r) => (parseTimecode(r.end) ?? 0) - (parseTimecode(r.start) ?? 0))
      )
  );
  const selected = available.find((t) => keyOf(t) === template);
  const chatClips = rows.flatMap((entry) => {
    const startMs = parseTimecode(entry.start),
      endMs = parseTimecode(entry.end);
    return startMs !== null && endMs !== null && startMs < endMs && endMs <= duration
      ? [{ id: entry.id, startMs, endMs }]
      : [];
  });
  function update(id: string, field: 'start' | 'end', v: string) {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: v } : r)));
    setTemplate('');
  }
  return (
    <div className="min-w-0 space-y-6">
      <form
        className="shorts-ranges clipper-range-editor"
        onSubmit={(event) => {
          event.preventDefault();
          if (onExport) return;
          const ranges = rows.map((r) => ({
            startMs: parseTimecode(r.start),
            endMs: parseTimecode(r.end),
          }));
          if (
            ranges.some(
              (r) =>
                r.startMs === null ||
                r.endMs === null ||
                r.startMs < 0 ||
                r.endMs > duration ||
                r.startMs >= r.endMs
            )
          ) {
            setShowErrors(true);
            return;
          }
          setShowErrors(false);
          void create(
            ranges.map((r) => ({
              startMs: r.startMs!,
              endMs: r.endMs!,
              crop: { fit, focalPoint: { x: 0.5, y: 0.5 } },
            })),
            engine,
            canvas,
            selected ? pin(selected) : undefined
          );
        }}
      >
        <div className="clipper-range-heading">
          <div>
            <h2>Clips</h2>
            <p>Enter seconds or a timecode, for example 90.5 or 01:30.500.</p>
          </div>
          <span className="clipper-range-count">
            {rows.length} {rows.length === 1 ? 'clip' : 'clips'}
          </span>
        </div>
        {showErrors && (
          <p role="alert">
            Check the times: the start must be before the end, and both must be within the video.
          </p>
        )}
        {storageFailed && <p role="status">Could not save clips in your browser.</p>}
        {sourceId && !onExport && (
          <ShortAssistant
            source={{ id: sourceId, durationMs: duration, captions }}
            onRanges={(ranges) => {
              setRows(ranges.map((r) => row(r.startMs, r.endMs)));
              setTemplate('');
            }}
          />
        )}
        <fieldset disabled={busy} className="shorts-controls clipper-range-controls">
          <legend className="sr-only">Selection and layout</legend>
          {rows.map((r, i) => (
            <fieldset className="shorts-range clipper-range-card" key={r.id}>
              <legend>Clip {i + 1}</legend>
              <div className="shorts-times clipper-range-times">
                {(['start', 'end'] as const).map((field) => (
                  <div key={field}>
                    <label>
                      {field === 'start' ? 'Start' : 'End'}
                      <input
                        type="text"
                        inputMode="decimal"
                        required
                        aria-invalid={
                          showErrors &&
                          (parseTimecode(r.start) === null ||
                            parseTimecode(r.end) === null ||
                            (parseTimecode(r.end) ?? 0) > duration ||
                            (parseTimecode(r.start) ?? 0) >= (parseTimecode(r.end) ?? 0))
                        }
                        value={r[field]}
                        onChange={(e) => update(r.id, field, e.target.value)}
                      />
                    </label>
                    <button
                      className="shorts-mark clipper-range-mark"
                      type="button"
                      onClick={() => update(r.id, field, formatTimecode(position()))}
                    >
                      Mark {field === 'start' ? 'start' : 'end'}
                    </button>
                  </div>
                ))}
                {onPreview && (
                  <button
                    type="button"
                    className="edit-button"
                    disabled={
                      parseTimecode(r.start) === null ||
                      parseTimecode(r.end) === null ||
                      (parseTimecode(r.end) ?? 0) > duration ||
                      (parseTimecode(r.start) ?? 0) >= (parseTimecode(r.end) ?? 0)
                    }
                    onClick={() => onPreview(parseTimecode(r.start)!, parseTimecode(r.end)!)}
                  >
                    <Play size={14} aria-hidden="true" /> Preview clip {i + 1}
                  </button>
                )}
                {onExport && (
                  <button
                    type="button"
                    className="studio-primary"
                    disabled={
                      parseTimecode(r.start) === null ||
                      parseTimecode(r.end) === null ||
                      (parseTimecode(r.end) ?? 0) > duration ||
                      (parseTimecode(r.start) ?? 0) >= (parseTimecode(r.end) ?? 0)
                    }
                    onClick={() =>
                      onExport(parseTimecode(r.start)!, parseTimecode(r.end)!, ratio, fit)
                    }
                  >
                    <Download size={14} aria-hidden="true" /> Export clip {i + 1}
                  </button>
                )}
                {rows.length > 1 && (
                  <button
                    type="button"
                    className="edit-button"
                    aria-label={'Remove clip ' + (i + 1)}
                    onClick={() => {
                      setRows((prev) => prev.filter((x) => x.id !== r.id));
                      setTemplate('');
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            </fieldset>
          ))}
          <button
            className="edit-button"
            type="button"
            onClick={() => {
              const previous = parseTimecode(rows.at(-1)?.end ?? '') ?? 0;
              setRows((prev) => [...prev, row(previous < duration ? previous : 0, duration)]);
              setTemplate('');
            }}
          >
            <Plus size={15} aria-hidden="true" /> Add clip
          </button>
          <fieldset className="shorts-settings clipper-range-settings">
            <legend>{onExport ? 'Output layout' : 'Project layout'}</legend>
            <div className="shorts-times clipper-range-times">
              {!onExport && (
                <label>
                  Engine
                  <select
                    value={engine}
                    onChange={(e) => {
                      setEngine(e.target.value as EngineId);
                      setTemplate('');
                    }}
                  >
                    <option value="remotion">Remotion</option>
                    <option value="hyperframes">HyperFrames</option>
                  </select>
                </label>
              )}
              <label>
                Format
                <select
                  value={ratio}
                  onChange={(e) => {
                    setRatio(e.target.value as AspectRatio);
                    setTemplate('');
                  }}
                >
                  {ASPECT_RATIO_OPTIONS.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Framing
              <select
                value={fit}
                onChange={(e) => setFit(e.target.value === 'cover' ? 'cover' : 'contain')}
              >
                <option value="cover">Fill canvas</option>
                <option value="contain">Show full video</option>
              </select>
            </label>
            {!onExport && (
              <label>
                Template
                <select
                  value={selected ? template : ''}
                  onChange={(e) => setTemplate(e.target.value)}
                >
                  <option value="">No template</option>
                  {available.map((t) => (
                    <option key={keyOf(t)} value={keyOf(t)}>
                      {t.name} · v{t.version}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {!onExport && selected?.kind === 'template' && (
              <LibraryPreview key={keyOf(selected)} entry={selected} />
            )}
            {!onExport && library.error && <p role="alert">{library.error}</p>}
          </fieldset>
          {onExport && <p>Export the selected video and audio with your chosen on-video text.</p>}
          {!onExport && (
            <button className="studio-primary" type="submit">
              Create {rows.length === 1 ? 'project' : rows.length + ' projects'}
            </button>
          )}
        </fieldset>
      </form>
      {onExport && sourceId && (
        <ClipSuggestions
          assetId={sourceId}
          clips={chatClips}
          cues={captions ?? []}
          available={chatAvailable}
          onAdd={(startMs, endMs) => setRows((current) => [...current, row(startMs, endMs)])}
        />
      )}
      {onExport && sourceId && (
        <ClipChat
          assetId={sourceId}
          clips={chatClips}
          captions={captions ?? []}
          available={chatAvailable}
        />
      )}
    </div>
  );
}
