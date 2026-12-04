'use client';
import { useEffect, useRef, useState } from 'react';
import type {
  AssetDescriptor,
  CaptionCue,
  EngineId,
  LibraryRef,
  ProjectRecord,
} from '@workspace/video-project';
import { registerSource, shortsRequest, transcribeSource } from '../lib/api';
import type { ShortRange } from '../lib/timing';
import { projectRequest } from '@/features/studio-projects/project-api';
import {
  batchKey,
  readBatch,
  readHandoff,
  clearHandoff,
  writeDraft,
  type ShortsHandoff,
} from '../lib/batch-draft';
import { notifyProjectSaved } from '@/features/studio-projects/project-api';
import type { AspectRatio } from '@/features/video/lib/aspect-ratios';
import type { ClipOverlays } from '../lib/local-export';

export function useShorts(ownerId?: string, sourceId?: string) {
  const [asset, setAsset] = useState<AssetDescriptor>(),
    [cues, setCues] = useState<CaptionCue[]>([]);
  const [transcribed, setTranscribed] = useState(false),
    [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [busy, setBusy] = useState(''),
    [error, setError] = useState('');
  const flight = useRef<AbortController | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [suggestions, setSuggestions] = useState<ShortsHandoff['ranges']>();
  const [storageFailed, setStorageFailed] = useState(false);
  const [exports, setExports] = useState<AssetDescriptor[]>([]);
  useEffect(() => {
    if (ownerId) {
      const batch = readBatch(ownerId);
      const handoff = readHandoff(ownerId);
      if (batch) {
        setAsset(batch.asset);
        setCues(batch.cues);
        setTranscribed(batch.transcribed);
        setProjects(batch.projects);
      }
      const requested = handoff?.assetId ?? sourceId;
      if (requested && (handoff || requested !== batch?.asset.id)) {
        void run('Preparing video…', async (signal) => {
          const result = await projectRequest<AssetDescriptor>(
            '/api/studio/assets/' + encodeURIComponent(requested) + '/metadata',
            { signal }
          );
          if (!result.mediaType.startsWith('video/') || !result.durationMs)
            throw new Error('Choose a video file with a known duration.');
          if (!signal.aborted) {
            setAsset(result);
            setCues(handoff?.cues ?? []);
            setTranscribed(!!handoff?.cues.length);
            setProjects([]);
            setSuggestions(handoff?.ranges);
            if (handoff) clearHandoff(ownerId);
          }
        });
      }
    }
    setLoaded(true);
    return () => {
      flight.current?.abort();
      flight.current = null;
    };
    // Restore for the mounted owner and source.
  }, [ownerId, sourceId]);
  useEffect(() => {
    if (loaded && ownerId && asset)
      setStorageFailed(
        !writeDraft(localStorage, batchKey(ownerId), { asset, cues, transcribed, projects })
      );
  }, [ownerId, loaded, asset, cues, transcribed, projects]);
  async function run(label: string, work: (signal: AbortSignal) => Promise<void>) {
    if (flight.current) return;
    const controller = new AbortController();
    flight.current = controller;
    setBusy(label);
    setError('');
    try {
      await work(controller.signal);
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(cause instanceof Error ? cause.message : 'Could not complete the operation.');
    } finally {
      if (flight.current === controller) {
        flight.current = null;
        if (!controller.signal.aborted) setBusy('');
      }
    }
  }
  function load(input: File | string) {
    return run(typeof input === 'string' ? 'Importing video… Longer videos may take several minutes.' : 'Preparing video…', async (signal) => {
      const result = await registerSource(input, signal);
      if (!result.mediaType.startsWith('video/') || !result.durationMs)
        throw Error('Choose a video file with a known duration.');
      if (!signal.aborted) {
        setAsset(result);
        setSuggestions(undefined);
        setCues([]);
        setTranscribed(false);
        setProjects([]);
        setExports([]);
      }
    });
  }
  function transcribe() {
    if (!asset?.hasAudio) return;
    return run('Transcribing audio…', async (signal) => {
      const result = await transcribeSource(asset.id, signal);
      if (!signal.aborted) {
        setCues(result.cues);
        setTranscribed(true);
      }
    });
  }
  function create(
    ranges: (ShortRange & {
      crop: { fit: 'cover' | 'contain'; focalPoint: { x: number; y: number } };
    })[],
    engine: EngineId,
    canvas: ProjectRecord['document']['canvas'],
    templateRef?: LibraryRef
  ) {
    if (!asset) return;
    return run('Creating projects…', async (signal) => {
      const created = await shortsRequest<ProjectRecord[]>(
        {
          action: 'create',
          input: {
            assetId: asset.id,
            sourceCaptions: cues,
            ranges,
            engine,
            canvas,
            templateRef,
          },
        },
        signal
      );
      if (!signal.aborted) {
        setProjects(created);
        if (created[0]) notifyProjectSaved(created[0].ownerId);
      }
    });
  }
  function exportLocal(
    startMs: number,
    endMs: number,
    ratio: AspectRatio,
    fit: 'cover' | 'contain',
    overlays?: ClipOverlays,
    focalPoint?: { x: number; y: number }
  ) {
    if (!asset) return;
    return run('Exporting clip…', async (signal) => {
      const result = await shortsRequest<AssetDescriptor>(
        {
          action: 'export-local',
          input: { assetId: asset.id, startMs, endMs, ratio, fit, overlays, focalPoint },
        },
        signal
      );
      if (!signal.aborted) setExports((previous) => [...previous, result]);
    });
  }
  function editCaption(id: string, text: string) {
    setCues((current) => current.map((cue) => (cue.id === id ? { ...cue, text } : cue)));
  }
  function addCaption(startMs: number, endMs: number, text: string) {
    setCues((current) =>
      [...current, { id: crypto.randomUUID(), startMs, endMs, text }].sort(
        (a, b) => a.startMs - b.startMs
      )
    );
    setTranscribed(true);
  }
  function removeCaption(id: string) {
    setCues((current) => current.filter((cue) => cue.id !== id));
  }
  function reset() {
    if (flight.current) return;
    if (ownerId) {
      writeDraft(localStorage, batchKey(ownerId), undefined);
      if (asset) writeDraft(localStorage, batchKey(ownerId) + ':' + asset.id, undefined);
    }
    setAsset(undefined);
    setSuggestions(undefined);
    setStorageFailed(false);
    setCues([]);
    setTranscribed(false);
    setProjects([]);
    setExports([]);
    setError('');
  }
  return {
    asset,
    cues,
    transcribed,
    projects,
    busy,
    error,
    load,
    transcribe,
    create,
    exportLocal,
    editCaption,
    addCaption,
    removeCaption,
    exports,
    reset,
    suggestions,
    storageFailed,
  };
}
