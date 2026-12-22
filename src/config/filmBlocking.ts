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
  const urgency = ease(span(t, 0.47, 0.61));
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
          -8.7 + 4.5 * near + 0.35 * urgency,
          6.1 - 2.58 * near - 0.38 * urgency,
          13.2 - 5.0 * near - 0.62 * urgency,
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

// Camera poses share one coordinate system: camera position followed by focal point.
type Pose = [number, number, number, number, number, number];
type Keyframe = [time: number, pose: Pose];
function cameraTrack(time: number, frames: readonly Keyframe[]): Pose {
  for (let i = 1; i < frames.length; i++) {
    const [end, to] = frames[i];
    if (time <= end) {
      const [start, from] = frames[i - 1];
      const blend = ease(span(time, start, end));
      return from.map((value, axis) => mix(value, to[axis], blend)) as Pose;
    }
  }
  return frames[frames.length - 1][1];
}

// A room-establishing shot, then a patient-height two-shot. The axis stays
// on the same side of both actors: their eye lines remain intelligible.
const wardTrack: Keyframe[] = [
  [0, [-2.14, 3.05, 6.35, 0.12, 1.08, -0.75]],
  [0.26, [-2.12, 2.67, 5.79, 0.12, 1.14, -0.69]],
  [0.52, [-1.76, 2.35, 5.33, 0.35, 1.37, -0.52]],
  [0.75, [-1.37, 2.22, 4.93, 0.45, 1.46, -0.48]],
  [1, [-1.48, 2.26, 5.06, 0.47, 1.41, -0.46]],
];

const radioTrack: Keyframe[] = [
  [0, [2.4, 2.23, 3.95, 0.25, 1.32, -0.1]],
  [0.30, [1.32, 1.79, 3.16, 0.12, 1.19, 0.06]],
  [0.64, [0.79, 1.54, 2.63, -0.04, 1.12, 0.03]],
  [1, [0.45, 1.47, 2.42, -0.07, 1.12, 0.03]],
];

const ferryTrack: Keyframe[] = [
  [0, [7.6, 4.65, 9.3, 0.34, 0.62, -1.7]],
  [0.44, [6.8, 4.1, 8.44, 0.2, 0.84, -2.13]],
  [1, [5.55, 3.51, 7.91, -0.63, 0.95, -2.61]],
];

export function campWard(progress: number, reducedMotion: boolean) {
  const t = reducedMotion ? 0.64 : clamp(progress);
  const approach = ease(span(t, 0.09, 0.38));
  const respond = ease(span(t, 0.68, 0.94));
  const wake = ease(span(t, .11, .33));
  const sit = ease(span(t, .30, .58));
  const gesture = ease(span(t, .43, .56)) * (1-ease(span(t, .71, .86)));
  return {
    camera: cameraTrack(t, wardTrack),
    ninaX: mix(2.28, 1.27, approach),
    ninaZ: mix(0.94, 0.06, approach),
    ninaYaw: mix(mix(-1.72, -1.42, approach), -0.9, respond),
    walking: !reducedMotion && t > 0.09 && t < 0.38,
    walkAmount: reducedMotion ? 0 : ease(span(t,.09,.16))*(1-ease(span(t,.30,.38))),
    eyesOpen: t >= 0.095 && !(t > 0.63 && t < 0.65),
    wake, sit, gesture,
    // Above the sheet from the first frame; rising torso hinges at the hips.
    // These are physical dimensions, not a translation of a disconnected head.
    patientPitch: mix(-1.34,-.16,sit)+wake*.055*(1-sit),
    patientHipY: .89,
    patientHipZ: -.09,
  };
}

export function radioFrame(progress: number, reducedMotion: boolean) {
  const t = reducedMotion ? 0.55 : clamp(progress);
  return {
    camera: cameraTrack(t, radioTrack),
    search: ease(span(t, 0.02, 0.23)),
    onAir: t >= 0.23,
    carrier: t >= 0.23 ? 0.58 + 0.42 * Math.sin(t * 85) ** 2 : 0,
    phase: reducedMotion ? 0.21 : t,
    tuning: ease(span(t,.035,.15))*(1-ease(span(t,.23,.38))),
  };
}

export function ferryFrame(progress: number, reducedMotion: boolean) {
  const t = reducedMotion ? 0.47 : clamp(progress);
  const approach = ease(span(t, 0.03, 0.65));
  return {
    camera: cameraTrack(t, ferryTrack),
    ferryZ: mix(-5.28, -3.49, approach),
    personZ: mix(5.11, 3.46, ease(span(t, 0.12, 0.62))),
    walking: !reducedMotion && t > 0.12 && t < 0.62,
  };
}
