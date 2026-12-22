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
  const { sun, sunset, warmth, dark } = valleyLight(hour, diffuseWeather);
  const day = saturate(sun * 1.38);
  const clear = 1 - saturate(diffuseWeather);
  const daylight = 1 - dark;
  const sky: RGB = [
    0.93 - dark * 0.31 + sunset * 0.012,
    0.985 - dark * 0.18 - sunset * 0.025,
    1.04 + dark * 0.02 + sunset * 0.018,
  ];
  const bounce: RGB = [
    0.64 + warmth * 0.15 - dark * 0.2,
    0.68 + warmth * 0.08 - dark * 0.17,
    0.56 - warmth * 0.03 + dark * 0.045,
  ];
  const key: RGB = [
    1 - dark * 0.4,
    0.982 - warmth * 0.235 - dark * 0.14,
    0.905 - warmth * 0.455 + dark * 0.1,
  ];
  return {
    sun,
    night: dark,
    sky,
    bounce,
    key,
    fill:
      daylight *
        (0.395 + day * 0.1 + sunset * 0.285 + (1 - transmission) * 0.1) +
      dark * 0.372,
    direct:
      daylight * ((0.08 + day * 0.665) * transmission + warmth * 0.485) +
      dark * 0.16,
    haze: sunset * 0.51 + warmth * 0.085,
    hazeTint: [
      0.64 + sunset * 0.07,
      0.43 - sunset * 0.075,
      0.3 + sunset * 0.005,
    ] as RGB,
    exposure: 1.24 + dark * 0.08 + sunset * 0.145 + (1 - transmission) * 0.05,
    contrast: 1.045 + daylight * clear * 0.048 + sunset * 0.033,
    vibrance: Math.round(14 + daylight * clear * 9 - dark * 6),
  };
}
