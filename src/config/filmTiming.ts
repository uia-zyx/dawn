// Leave time to read long subtitles, even if a scene cuts between sets.
export function subtitleDuration(subtitle: string): number {
  return Math.min(13, Math.max(6, 2.8 + Array.from(subtitle.trim()).length / 15));
}
