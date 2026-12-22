import {qualityProfiles} from "./qualityProfiles";
const clamp = (x: number) => Math.min(1, Math.max(0, x));

// Separate from the rain indicator and mud mechanics: a wet surface takes
// time to gather rain, and remains wet briefly after the sky clears.
export function blendRainFilm(current: number, rain: number, dt: number) {
  const target = clamp(rain);
  const tau = target > current ? 13 : 77;
  return clamp(target + (current - target) * Math.exp(-Math.max(0, dt) / tau));
}

export function rainVisualProfile(
  rain: number,
  storm: number,
  lowPower: boolean,
  reduced: boolean,
  profile=qualityProfiles.rain,
) {
  const gust = clamp(storm);
  return {
    active: rain > 0.035,
    count: lowPower ? Math.round(profile.count*.56) : profile.count,
    coverage: clamp(rain) * (0.76 + 0.24 * gust) * (reduced ? 0.69 : 1),
    speed: reduced ? 0.39 : 1,
    wind: 2.2 + gust * 3.8,
    opacity: profile.opacity + gust * 0.15,
  };
}
