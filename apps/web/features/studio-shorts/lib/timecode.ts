/** Parse seconds, MM:SS or HH:MM:SS into integer milliseconds. */
export function parseTimecode(value: string): number | null {
  const text = value.trim();
  if (!/^(?:\d+:){0,2}\d+(?:\.\d{1,3})?$/.test(text)) return null;
  const parts = text.split(':');
  if (parts.length > 1 && Number(parts.at(-1)) >= 60) return null;
  if (parts.length === 3 && Number(parts[1]) >= 60) return null;
  const seconds = parts.reduce((total, part) => total * 60 + Number(part), 0);
  const milliseconds = Math.round(seconds * 1000);
  return Number.isSafeInteger(milliseconds) ? milliseconds : null;
}

export function formatTimecode(milliseconds: number): string {
  const ms = Math.max(0, Math.round(milliseconds));
  const hours = Math.floor(ms / 3_600_000);
  const minutes = Math.floor((ms % 3_600_000) / 60_000);
  const seconds = Math.floor((ms % 60_000) / 1000);
  const fraction = ms % 1000;
  const leading = hours
    ? `${hours}:${String(minutes).padStart(2, '0')}`
    : String(minutes).padStart(2, '0');
  return `${leading}:${String(seconds).padStart(2, '0')}.${String(fraction).padStart(3, '0')}`;
}
