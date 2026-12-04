export type ClipOverlays = {
  captions: { startMs: number; endMs: number; text: string }[];
  name: string;
  title: string;
  credit: string;
  style?: { size: 'small' | 'medium' | 'large'; color: 'white' | 'yellow' };
};

export function clipOverlays(
  cues: { startMs: number; endMs: number; text: string }[],
  startMs: number,
  endMs: number,
  text: { name: string; title: string; credit: string },
  includeCaptions: boolean,
  style?: ClipOverlays['style']
): ClipOverlays {
  const captions = includeCaptions
    ? cues
        .filter((cue) => cue.startMs < endMs && cue.endMs > startMs && cue.text.trim())
        .map((cue) => ({
          startMs: Math.max(startMs, cue.startMs),
          endMs: Math.min(endMs, cue.endMs),
          text: cue.text.trim(),
        }))
    : [];
  if (captions.length > 100)
    throw new Error('This clip has more than 100 captions. Choose a shorter range.');
  if (captions.some((cue) => cue.text.length > 300))
    throw new Error('A caption exceeds 300 characters. Shorten it before exporting.');
  return {
    captions,
    name: text.name.trim(),
    title: text.title.trim(),
    credit: text.credit.trim(),
    ...(style ? { style } : {}),
  };
}
