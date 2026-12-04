import { expect, it } from 'vitest';
import { clipOverlays } from './local-export';

it('clips caption timing to the selected source range and preserves edited text', () => {
  const result = clipOverlays(
    [
      { startMs: 500, endMs: 1500, text: '  First  ' },
      { startMs: 1800, endMs: 2500, text: 'Second' },
      { startMs: 4000, endMs: 5000, text: 'Outside' },
    ],
    1000,
    2000,
    { name: ' Ada ', title: ' Host ', credit: ' Source ' },
    true
  );
  expect(result).toEqual({
    captions: [
      { startMs: 1000, endMs: 1500, text: 'First' },
      { startMs: 1800, endMs: 2000, text: 'Second' },
    ],
    name: 'Ada',
    title: 'Host',
    credit: 'Source',
  });
});
it('honors caption toggle and rejects selections over the renderer limits', () => {
  const text = { name: '', title: '', credit: '' };
  const cue = { startMs: 0, endMs: 100, text: 'hi' };
  expect(clipOverlays([cue], 0, 100, text, false).captions).toEqual([]);
  expect(clipOverlays([cue], 0, 100, text, true, { size: 'large', color: 'yellow' }).style).toEqual(
    { size: 'large', color: 'yellow' }
  );
  expect(() => clipOverlays(Array(101).fill(cue), 0, 100, text, true)).toThrow(/100 captions/);
  expect(() => clipOverlays([{ ...cue, text: 'a'.repeat(301) }], 0, 100, text, true)).toThrow(
    /300 characters/
  );
});
