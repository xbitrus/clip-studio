// @vitest-environment jsdom
import { act, fireEvent, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useClipPreview } from './use-clip-preview';

afterEach(() => vi.restoreAllMocks());

function player() {
  const video = document.createElement('video');
  const play = vi.spyOn(video, 'play').mockResolvedValue();
  const pause = vi.spyOn(video, 'pause').mockImplementation(() => {});
  return { video, play, pause, ref: { current: video } };
}

it('plays only the selected source range, including fractional seconds across a minute', () => {
  const { video, play, pause, ref } = player();
  const { result } = renderHook(() => useClipPreview(ref, 'source-a'));
  act(() => result.current.preview(59_750, 61_125));
  expect(video.currentTime).toBe(59.75);
  expect(play).toHaveBeenCalledOnce();
  video.currentTime = 60.5;
  fireEvent.timeUpdate(video);
  expect(pause).not.toHaveBeenCalled();
  video.currentTime = 61.2;
  fireEvent.timeUpdate(video);
  expect(pause).toHaveBeenCalledOnce();
  expect(video.currentTime).toBe(61.125);
});

it('returns control to the source player after seeking outside the range', () => {
  const { video, pause, ref } = player();
  const { result } = renderHook(() => useClipPreview(ref, 'source-a'));
  act(() => result.current.preview(1000, 3000));
  video.currentTime = 5;
  fireEvent.seeking(video);
  fireEvent.timeUpdate(video);
  expect(pause).not.toHaveBeenCalled();
});

it('removes the old range when the source changes', () => {
  const { video, pause, ref } = player();
  const { result, rerender } = renderHook(({ source }) => useClipPreview(ref, source), {
    initialProps: { source: 'source-a' },
  });
  act(() => result.current.preview(1000, 3000));
  rerender({ source: 'source-b' });
  video.currentTime = 4;
  fireEvent.timeUpdate(video);
  expect(pause).not.toHaveBeenCalled();
});

it('shows a recoverable error if playback is rejected', async () => {
  const { play, ref } = player();
  play.mockRejectedValue(new Error('Playback blocked'));
  const { result } = renderHook(() => useClipPreview(ref, 'source-a'));
  act(() => result.current.preview(1000, 3000));
  await waitFor(() => expect(result.current.error).toMatch(/Could not play/));
});

it('clears the playback error when changing sources, including when returning to the first source', async () => {
  const { play, ref } = player();
  play.mockRejectedValue(new Error('Playback blocked'));
  const { result, rerender } = renderHook(({ source }) => useClipPreview(ref, source), {
    initialProps: { source: 'source-a' },
  });
  act(() => result.current.preview(1000, 3000));
  await waitFor(() => expect(result.current.error).toMatch(/Could not play/));
  rerender({ source: 'source-b' });
  expect(result.current.error).toBeUndefined();
  rerender({ source: 'source-a' });
  expect(result.current.error).toBeUndefined();
});
