import { valleyLight } from "./valleyLight";

type RGB = [number, number, number];
const saturate = (x: number) => Math.min(1, Math.max(0, x));

// Separate sky, reflected light and the sun. Keep total illumination near one
// on upward-facing surfaces: StandardMaterial clips each channel before texture
// color, losing warmer hues and form if full-strength sky and sun are added.
export function terrainLight(
  hour: number,
  transmission: number,
  diffuseWeather: number,
) {
  const { sun, sunset, sunrise, warmth, dark } = valleyLight(hour, diffuseWeather);
  const day = saturate(sun * 1.38);
  const clear = 1 - saturate(diffuseWeather);
  const daylight = 1 - dark;
  const sky: RGB = [
    0.93 - dark * 0.42 - warmth * 0.045,
    0.985 - dark * 0.23 - warmth * 0.035,
    1.04 + dark * 0.02 + warmth * 0.087,
  ];
  const bounce: RGB = [
    0.66 + warmth * 0.16 - dark * 0.27,
    0.66 + warmth * 0.08 - dark * 0.21,
    0.59 - warmth * 0.06 + dark * 0.045,
  ];
  const key: RGB = [
    1 - dark * 0.4,
    0.966 - sunset * 0.23 - sunrise * 0.15 - dark * 0.19,
    0.886 - sunset * 0.42 - sunrise * 0.30 + dark * 0.1,
  ];
  return {
    sun,
    night: dark,
    sky,
    bounce,
    key,
    fill:
      daylight *
        (0.375 + day * 0.1 + sunset * 0.285 + (1 - transmission) * 0.1) +
      dark * 0.372,
    direct:
      daylight * ((0.08 + day * 0.665) * transmission + warmth * 0.485) +
      dark * 0.16,
    haze: sunset * 0.52 + sunrise * 0.43 + warmth * 0.08,
    hazeTint: [
      0.61 + sunset * 0.075 + sunrise * 0.05,
      0.49 - sunset * 0.035 + sunrise * 0.055,
      0.43 + sunrise * 0.075,
    ] as RGB,
    exposure: 1.19 + dark * 0.13 + sunset * 0.145 + (1 - transmission) * 0.05,
    contrast: 1.065 + daylight * clear * 0.062 + sunset * 0.033,
    vibrance: Math.round(6 + daylight * clear * 7 - dark * 4),
  };
}
