const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};

export function openingCrash(progress: number, reducedMotion: boolean) {
  // Blocking aligns the pedestrian and the lane without depicting injury.
  const t = reducedMotion ? 0.62 : clamp(progress);
  const approach = ease(t / 0.88);
  const headlight = -9.5 + 9.05 * approach;
  const pedestrianZ = 4.12 - 2.98 * ease((t - 0.11) / 0.76);
  return {
    vanX: headlight - 2.4,
    pedestrianZ,
    near: ease((t - 0.31) / 0.48),
    blackout: !reducedMotion && t >= 0.88,
    horn: t >= 0.69,
    braking: t >= 0.73,
  };
}

export function subtitleSpeaker(subtitle: string) {
  const match =
    /^(Гриша|Мира|Тимур|Вера|Анна|Нина|Корин|Диспетчер|Дежурный лагеря)\s*(?:\/|:)\s*(.*)$/.exec(
      subtitle,
    );
  return match
    ? { speaker: match[1], text: match[2] }
    : { speaker: null, text: subtitle };
}
