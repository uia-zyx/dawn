const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};

const span = (t: number, start: number, end: number) =>
  clamp((t - start) / (end - start));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export const crashBeats = {
  horn: 0.47,
  braking: 0.52,
  contact: 0.615,
  reveal: 0.7,
  stopped: 0.83,
} as const;

export function openingCrash(progress: number, reducedMotion: boolean) {
  // A static view of the hazard, without a sudden cut, for reduced motion.
  const t = reducedMotion ? 0.59 : clamp(progress);
  const approach = span(t, 0.03, crashBeats.braking);
  const slide = span(t, crashBeats.braking, crashBeats.stopped);
  const distanceUnderBraking = 1 - (1 - slide) ** 2;
  const vanX =
    t < crashBeats.braking
      ? mix(-19.1, -6.0, approach)
      : mix(-6.0, 0.8, distanceUnderBraking);
  const turn = ease(span(t, 0.52, 0.84));
  const near = ease(span(t, 0.18, 0.65));
  const aftermath = t >= crashBeats.reveal;
  return {
    vanX,
    vanZ: 0.06 + 0.98 * turn,
    vanYaw: -0.59 * turn,
    pedestrianZ: mix(4.12, 1.15, ease(span(t, 0.035, 0.57))),
    pedestrianYaw: Math.PI + 1.4 * ease(span(t, 0.5, 0.64)),
    walking: !reducedMotion && t > 0.035 && t < 0.52,
    horn: !reducedMotion && t >= crashBeats.horn,
    braking: !reducedMotion && t >= crashBeats.braking,
    brakeLights: t >= crashBeats.braking,
    contact: !reducedMotion && t >= crashBeats.contact,
    blackout: !reducedMotion && t >= crashBeats.contact && !aftermath,
    aftermath,
    hazardOn: aftermath && (t < 0.84 || t >= 0.92),
    camera: aftermath
      ? [-3.6 + 0.65 * ease(span(t, 0.74, 1)), 4.8, 8.3, 0.9, 0.52, 0.95]
      : [
          -8.7 + 4.6 * near,
          6.1 - 2.8 * near,
          13.2 - 5.3 * near,
          -6.0 + 5.7 * near,
          0.72,
          0.9,
        ],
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
