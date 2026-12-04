'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

/** Plays one source range without changing the saved clip or its export. */
export function useClipPreview(videoRef: RefObject<HTMLVideoElement | null>, sourceId?: string) {
  const [error, setError] = useState<string>();
  const [errorSourceId, setErrorSourceId] = useState(sourceId);
  const cancelRef = useRef<() => void>(() => {});

  if (errorSourceId !== sourceId) {
    setErrorSourceId(sourceId);
    setError(undefined);
  }

  useEffect(() => () => cancelRef.current(), [sourceId]);

  const preview = useCallback(
    (startMs: number, endMs: number) => {
      cancelRef.current();
      setError(undefined);
      const video = videoRef.current;
      if (
        !video ||
        !Number.isFinite(startMs) ||
        !Number.isFinite(endMs) ||
        startMs < 0 ||
        endMs <= startMs
      )
        return;

      const start = startMs / 1000;
      const end = endMs / 1000;
      let active = true;
      const cancel = () => {
        active = false;
        video.removeEventListener('timeupdate', onTimeUpdate);
        video.removeEventListener('seeking', onSeeking);
      };
      const onTimeUpdate = () => {
        if (video.currentTime >= end) {
          video.pause();
          video.currentTime = end;
          cancel();
        }
      };
      // A manual seek outside the selection returns control to the source player.
      const onSeeking = () => {
        if (video.currentTime < start - 0.05 || video.currentTime > end + 0.05) cancel();
      };
      cancelRef.current = cancel;
      video.addEventListener('timeupdate', onTimeUpdate);
      video.addEventListener('seeking', onSeeking);
      try {
        video.currentTime = start;
        void video.play().catch(() => {
          if (!active) return;
          cancel();
          setError(
            'Could not play the clip. Try again using the video controls.'
          );
        });
      } catch {
        cancel();
        setError(
          'Could not play the clip. Try again using the video controls.'
        );
      }
    },
    [videoRef]
  );

  return { preview, error };
}
