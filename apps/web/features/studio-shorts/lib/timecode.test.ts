import { describe, expect, it } from 'vitest';
import { formatTimecode, parseTimecode } from './timecode';

describe('shorts timecodes', () => {
  it('accepts seconds and timecodes across minute and hour boundaries', () => {
    expect(parseTimecode('90.5')).toBe(90500);
    expect(parseTimecode('01:00.001')).toBe(60001);
    expect(parseTimecode('1:02:03.456')).toBe(3723456);
    expect(formatTimecode(3723456)).toBe('1:02:03.456');
    expect(formatTimecode(60001)).toBe('01:00.001');
  });

  it('rejects ambiguous or malformed input', () => {
    for (const value of ['', '-1', '1:60', '1:60:00', '1.2345', '1:2:3:4', '1e3']) {
      expect(parseTimecode(value)).toBeNull();
    }
  });
});
