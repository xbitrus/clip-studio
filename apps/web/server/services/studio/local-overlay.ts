import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';

export type ClipOverlays = {
  captions: { startMs: number; endMs: number; text: string }[];
  name: string;
  title: string;
  credit: string;
  style?: { size: 'small' | 'medium' | 'large'; color: 'white' | 'yellow' };
};
const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!
  );
function wrap(text: string, max: number) {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines: string[] = [];
  for (const word of words) {
    for (let offset = 0; offset < word.length; offset += max) {
      const part = word.slice(offset, offset + max);
      if (!lines.length || lines[lines.length - 1]!.length + part.length + 1 > max || offset > 0)
        lines.push(part);
      else lines[lines.length - 1] += ' ' + part;
    }
  }
  return lines;
}

/** Build a timed, transparent image track for FFmpeg, without requiring libass or drawtext. */
export async function makeOverlayTrack(
  directory: string,
  width: number,
  height: number,
  startMs: number,
  endMs: number,
  overlays: ClipOverlays
) {
  const cues = overlays.captions
    .map((cue) => ({
      ...cue,
      startMs: Math.max(cue.startMs, startMs),
      endMs: Math.min(cue.endMs, endMs),
    }))
    .filter((cue) => cue.text.trim() && cue.endMs > cue.startMs)
    .sort((a, b) => a.startMs - b.startMs);
  const hasStatic = [overlays.name, overlays.title, overlays.credit].some((s) => s.trim());
  if (!cues.length && !hasStatic) return undefined;
  const segments: { text: string; duration: number }[] = [];
  let cursor = startMs;
  for (const cue of cues) {
    const from = Math.max(cursor, cue.startMs);
    if (from > cursor) segments.push({ text: '', duration: from - cursor });
    if (cue.endMs > from) segments.push({ text: cue.text, duration: cue.endMs - from });
    cursor = Math.max(cursor, cue.endMs);
  }
  if (cursor < endMs) segments.push({ text: '', duration: endMs - cursor });
  if (!segments.length) segments.push({ text: '', duration: endMs - startMs });
  const scale = { small: 0.8, medium: 1, large: 1.2 }[overlays.style?.size ?? 'medium'];
  const fontSize = Math.round(width * (width > height ? 0.038 : 0.055) * scale);
  const safe = (s: string) => escape(s.trim());
  const staticSvg =
    `<text x="${width * 0.05}" y="${height * 0.065}" font-size="${Math.round(fontSize * 0.65)}" font-weight="700">${safe(overlays.name)}</text>` +
    `<text x="${width * 0.05}" y="${height * 0.095}" font-size="${Math.round(fontSize * 0.45)}">${safe(overlays.title)}</text>` +
    `<text x="${width * 0.95}" y="${height * 0.065}" text-anchor="end" font-size="${Math.round(fontSize * 0.45)}">${safe(overlays.credit)}</text>`;
  const manifest: string[] = ['ffconcat version 1.0'];
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i]!;
    const lines = wrap(segment.text, width > height ? 42 : 26);
    const captionSize = Math.min(
      fontSize,
      Math.floor((height * 0.32) / Math.max(1, lines.length * 1.2))
    );
    const captionStart = height * 0.9 - Math.max(0, lines.length - 1) * captionSize * 1.2;
    const caption = lines
      .map(
        (line, n) =>
          `<text x="${width / 2}" y="${captionStart + n * captionSize * 1.2}" text-anchor="middle" font-size="${captionSize}" font-weight="700" fill="${overlays.style?.color === 'yellow' ? '#ffe44d' : '#ffffff'}">${escape(line)}</text>`
      )
      .join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><g font-family="Arial, sans-serif" fill="white" stroke="black" stroke-width="${Math.max(2, Math.round(fontSize * 0.09))}" paint-order="stroke fill">${staticSvg}${caption}</g></svg>`;
    const path = join(directory, `overlay-${i}.png`);
    await sharp(Buffer.from(svg)).png().toFile(path);
    manifest.push(`file 'overlay-${i}.png'`, `duration ${(segment.duration / 1000).toFixed(3)}`);
  }
  manifest.push(`file 'overlay-${segments.length - 1}.png'`);
  const path = join(directory, 'overlay.ffconcat');
  await writeFile(path, manifest.join('\n') + '\n');
  return path;
}
