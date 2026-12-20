import type { Chunk, Point } from "./types";
export const channel = (z: number) => (((z + 64) % 416) + 416) % 416;
export const center = (x: number) =>
  19 + Math.round(2 * Math.sin(Math.floor(x / 2) / 6));
export const bridge = (x: number) => ((x % 64) + 64) % 64 < 8;
export const depth = ({ x, z }: Point) => Math.abs(channel(z) - center(x));
export const swimming = (p: Point) => depth(p) < 5 && !bridge(p.x);
export const bank = (p: Point) => depth(p) >= 5 && depth(p) < 8 && !bridge(p.x);
export function riverChunk(c: Chunk, random: () => number) {
  const { x0, z0 } = c;
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    col: number,
  ) {
    c.ground.push([x0 + x, y, z0 + z, w, h, d, col]);
  }
  box(16, -0.25, 16, 32, 0.45, 32, 0x897849);
  box(16, 0, 4, 32, 0.06, 8, 0x48484a);
  for (let i = 0; i < 32; i += 2) {
    const z = center(x0 + i);
    box(i + 1, 0.033, z, 2, 0.05, 12, 0xbca475);
    box(i + 1, 0.066, z, 2, 0.06, 10, random() < 0.5 ? 0x345f72 : 0x366679);
    box(i + 1, 0.1, z, 2, 0.04, 6, 0x264d62);
    for (let j = 0; j < 8; j++) {
      box(
        i + random() * 1.6,
        0.128,
        z + random() * 9 - 4.5,
        0.4,
        0.014,
        0.08,
        0x6593a3,
      );
      if (!bridge(x0 + i))
        box(
          i + random() * 2,
          0.28,
          z + (j % 2 ? 1 : -1) * (5 + random()),
          0.09,
          0.3 + random() * 0.7,
          0.1,
          0x86833c,
        );
    }
  }
  if (bridge(x0)) {
    box(4, 0.02, 20, 8, 0.07, 24, 0x514f48);
    for (let i = 0; i < 38; i++)
      box(4, 0.165, 9 + i * 0.5, 8, 0.09, 0.46, i % 2 ? 0x77624c : 0x8e7257);
    for (const x of [0.2, 7.8]) {
      box(x, 0.8, 18, 0.16, 0.13, 19, 0x6a4431);
      for (let z = 9; z < 28; z += 3) box(x, 0.5, z, 0.2, 1.1, 0.2, 0x4c4239);
    }
  }
}
