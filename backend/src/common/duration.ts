const UNIT_SECONDS: Record<string, number> = {
  s: 1,
  m: 60,
  h: 60 * 60,
  d: 24 * 60 * 60,
};

/** Разбирает длительность вроде 15m, 24h, 3600s или простое число секунд. */
export function parseDurationSeconds(value: string, label = 'duration'): number {
  const normalized = value.trim();
  if (/^\d+$/.test(normalized)) {
    const seconds = Number(normalized);
    if (seconds > 0) return seconds;
  }
  const match = /^(\d+)([smhd])$/.exec(normalized);
  if (match) {
    const seconds = Number(match[1]) * UNIT_SECONDS[match[2]];
    if (seconds > 0) return seconds;
  }
  throw new Error(`Invalid ${label}: "${value}". Use formats like 15m, 24h, 30s.`);
}

export function addSeconds(date: Date, seconds: number): Date {
  return new Date(date.getTime() + seconds * 1000);
}
