import {qualityProfiles} from "./qualityProfiles";
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const wrap = (i: number, size: number) => ((i % size) + size) % size;

function cell(x: number, z: number, count: number) {
  let n =
    Math.imul(wrap(x, count) + 381, 1_597_334_677) ^
    Math.imul(wrap(z, count) + 271, 3_812_015_801) ^
    Math.imul(count, 1_101_234_647);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
function cover(x: number, z: number, count: number) {
  x *= count;
  z *= count;
  const ix = Math.floor(x),
    iz = Math.floor(z);
  const a = smooth(x - ix),
    b = smooth(z - iz);
  return mix(
    mix(cell(ix, iz, count), cell(ix + 1, iz, count), a),
    mix(cell(ix, iz + 1, count), cell(ix + 1, iz + 1, count), a),
    b,
  );
}

// A single, seamlessly repeating mask is generated once and shared by all material
// receivers. Large lobes give soft cloud bodies while two smaller octaves break up edges.
export function cloudOpacity(u: number, v: number) {
  const shape =
    cover(u, v, 7) * 0.63 + cover(u, v, 13) * 0.26 + cover(u, v, 23) * 0.11;
  return smooth((shape - 0.39) / 0.32);
}

export function cloudLighting(
  time: number,
  sunlight: number,
  storm: number,
  rain: number,
  snow: number,
  lightning: number,
  enabled: boolean,
  reducedMotion: boolean,
  profile=qualityProfiles.cloud,
) {
  const diffuseWeather = Math.max(storm, rain * 0.83, snow * 0.67);
  const t = reducedMotion ? 0 : time;
  // This changes a shared uniform, never a texture, mesh or shadow map.
  return {
    x: wrap(-t * profile.drift - 0.34, 1),
    z: wrap(t * profile.drift * (.0035/.0061) + 0.18, 1),
    strength: enabled
      ? profile.strength *
        smooth(sunlight * 2.4) *
        (1 - diffuseWeather * 0.83) *
        (1 - clamp(lightning))
      : 0,
    threshold: 0.22 - diffuseWeather * 0.08,
  };
}
