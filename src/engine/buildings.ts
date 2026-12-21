import { lane, storey, progress } from "./stairs";
import { sites, ruinKey } from "./region";
import { localBunkerType } from "../systems/bunkers";
import { sample, seedKey } from "./scenery";
import { world } from "./state";
import { destroyed, wallColors } from "./world";
import { dynamic } from "./render";

export function buildings() {
  const p = world.player;
  const seed = seedKey(world.seed);
  for (const s of sites) {
    const { x, z, radius: r, floors: n, kind } = s;
    const dx = Math.abs(p.x - x),
      dz = p.z - z;
    if (dx > 42 || Math.abs(dz) > 48 || destroyed.has(ruinKey(s))) continue;
    const box = (
      a: number,
      h: number,
      b: number,
      w: number,
      y: number,
      d: number,
      c: number,
    ) => dynamic.box(x + a, h, z + b, w, y, d, c);
    const inside = dx < r + 0.7 && Math.abs(dz) < r + 0.7;
    if (!inside && dx < r + 1 && dz < 0 && -dz < r + 2.25 * n + 2) continue;
    const w = 2 * r + 1,
      paint = wallColors[(kind + Math.abs(Math.floor(z))) % wallColors.length];
    for (
      let level = inside ? 0 : 1;
      level < (inside ? world.floor - 1 : n);
      level++
    ) {
      const y = level * 2.8;
      box(0, y, 0, w + 0.4, 0.28, w + 0.45, 0x6a6860);
      if (inside) {
        for (const side of [-1, 1]) {
          box(0, y + 1.4, side * r, w, 2.7, 0.45, paint);
          box(side * r, y + 1.4, 0, 0.45, 2.7, w, paint);
        }
      } else box(0, y + 1.4, 0, w, 2.7, w, paint);
      for (let i = -r + 2; i <= r - 2; i += 3) {
        const light = (k: number) =>
          Math.sin(k * 21 + level * 5 + x) > 0.79 ? 0xffc575 : 0x344454;
        box(i, y + 1.48, r + 0.54, 1.7, 1.46, 0.1, light(i));
        box(i, y + 1.48, r + 0.61, 0.09, 1.46, 0.12, 0xc9bd9e);
        box(i, y + 0.7, r + 0.65, 2, 0.12, 0.38, 0xd3c6b5);
        if ((i + r) % 9 === 5) {
          box(i, y + 0.26, r + 1, 2.6, 0.19, 1.2, 0xbdb7a1);
          box(
            i,
            y + 0.7,
            r + 1.58,
            2.6,
            0.79,
            0.13,
            level % 2 ? 0x627875 : 0x905143,
          );
        }
        box(
          (p.x > x ? 1 : -1) * (r + 0.54),
          y + 1.5,
          i,
          0.1,
          1.42,
          1.6,
          light(i + 3),
        );
      }
    }
    if (inside) {
      const h = storey * (world.floor - 1);
      const slab = (l: number, right: number, a: number, b: number) =>
        box(
          (l + right) / 2,
          h - 0.09,
          (a + b) / 2,
          right - l,
          0.18,
          b - a,
          0x956f4e,
        );
      if (world.floor > 1) {
        const hole = lane(world.floor - 1);
        slab(-r, r, -r, 0);
        slab(-r, r, 4, r);
        slab(-r, hole - 0.73, 0, 4);
        slab(hole + 0.73, r, 0, 4);
      }
      for (const lower of [world.floor - 1, world.floor]) {
        if (lower < 1 || lower >= n) continue;
        const a = lane(lower);
        for (let i = 0; i < 16; i++) {
          const z = (i + 0.5) / 4,
            y = storey * (lower - 1 + progress(lower, z));
          box(a, y - 0.075, z, 1.42, 0.16, 0.25, 0xaca394);
          box(a, y + 0.013, z, 1.39, 0.025, 0.04, i % 4 ? 0x574b3e : 0xffb23d);
          if (i % 3 === 0)
            box(a - 0.69, y + 0.36, z, 0.065, 0.75, 0.065, 0x51483c);
          box(a - 0.69, y + 0.75, z, 0.09, 0.19, 0.26, 0xcc8b38);
        }
      }
      const roomColor=kind===2?0xa9a694:kind===3?0x727870:
        [0x807763,0x9c8170,0x798474][Math.floor(sample(seed,x,z,world.floor)*3)];
      for(const side of [-1,1]) {
        // Trim sits on the existing wall; door and stair lanes remain open.
        box(side*(r-.11),h+.14,0,.15,.22,r*1.83,0x483e35);
        box(side*(r-.12),h+.54,-r*.55,.08,.54,r*.52,roomColor);
        box(side*(r-.11),h+.52,r*.56,.08,.48,r*.52,roomColor);
        for(let i=0;i<4;i++) box(side*(r-.095),h+.3+i*.16,-r*.48,.10,.045,.93,0x514b44);
      }
      if(kind===2 || kind===3) {
        const tint=kind===2 ? 0x627f80 : localBunkerType(s,world.seed)==="occupied"?0x9d8b63:0x535e5a;
        box(r-1.6,h+.024,-r*.45,2.25,.04,2.3,tint);
        box(r-.27,h+1.18,-r*.6,.08,.26,1.06,0xb7b097);
      } else {
        const colors=[0xa6644b,0x466f74,0x8c7848];
        const shade=colors[Math.floor(sample(seed,x+world.floor,z,52)*3)];
        box(r*.55,h+.024,-r*.55,Math.min(r*.48,2.8),.042,Math.min(r*.63,3.8),shade);
        for(let n=0;n<4;n++) box(r*.55,h+.048,-r*.55+(n-1.5)*.41,Math.min(r*.44,2.65),.012,.045,0xd1ad7c);
      }
      if (n > 1) {
        box(
          1.8,
          h + 0.023,
          -0.4,
          2.4,
          0.04,
          2,
          [0x865347, 0x405e60, 0xa4774a][world.floor % 3],
        );
        for (let i = 0; i < world.floor; i++)
          box(-3.4 + i * 0.18, h + 0.03, 4.25, 0.1, 0.05, 0.22, 0xffcb50);
      }
      continue;
    }
    const y = n * storey;
    if (n === 1 && ![0, 8, 12, 13].includes(kind)) {
      const metal = [0x834234, 0x445861, 0x466459][Math.abs(Math.floor(x)) % 3];
      for (let i = 0; i <= r; i++)
        box(
          0,
          y + i * 0.27,
          0,
          w + 1,
          0.32,
          w + 1 - 2 * i,
          metal + (i % 2) * 0x080604,
        );
      box(0, y + r * 0.27 + 0.19, 0, w + 1.1, 0.19, 0.5, 0x473d36);
    } else {
      box(0, y, 0, w + 0.6, 0.38, w + 0.6, 0x494e51);
      for (const side of [-1, 1]) {
        box(side * (r + 0.55), y + 0.32, 0, 0.3, 0.52, w + 0.4, paint);
        box(0, y + 0.32, side * (r + 0.55), w + 0.4, 0.52, 0.3, paint);
      }
      for (let i = 0; i < 3; i++) {
        box(-3 + i * 1.8, y + 0.58, 2, 1.4, 0.84, 1.5, 0x868885);
        box(-3 + i * 1.8, y + 1, 2, 1, 0.04, 1, 0x343b40);
      }
      for (let i = -r; i <= r; i += 2)
        box(i, y + 0.21, 0, 0.045, 0.03, w, 0x666666);
    }
    box(3, y + 1.4, -3, 1.15, 3, 1.15, 0x895745);
    box(3, y + 2.97, -3, 1.39, 0.19, 1.39, 0x423e37);
    box(-3, y + 2, -2, 0.09, 4, 0.09, 0x353535);
    for (let i = 0; i < 3; i++)
      box(-3, y + 3 + i * 0.4, -2, 2 - i * 0.4, 0.07, 0.07, 0x333333);
  }
}
