import { channel, riverChunk } from "./river";
import { VoxelBatch } from "../engine/render";
import type { Chunk, Point } from "../engine/types";
import { dist, seeded } from "../engine/math";
import { createCar } from "../systems/vehicles";
import { world } from "../engine/state";
export const CHUNK = 32;
export const chunks = new Map<string, Chunk>();
export const destroyed = new Set<string>();
export const generatedCars = new Set<string>();
export const collected = new Set<string>();

export const wallColors = [0xb29a7c, 0x9c7770, 0x8d9996, 0xb7b1a3, 0x927f69];

export const carColors = [
  0xb83e3a, 0x316095, 0xd7a641, 0x47794a, 0xe1e1d9, 0x55545b,
];

export function createChunk(cx: number, cz: number) {
  const key = cx + "," + cz;
  const random = seeded(cx, cz);

  const x0 = cx * CHUNK;
  const z0 = cz * CHUNK;

  const chunk: Chunk = {
    key,
    x0,
    z0,
    objects: [],
    ground: [],
    batch: new VoxelBatch(1400),
    dirty: true,
  };

  chunks.set(key, chunk);
  if (channel(z0) === 0) {
    riverChunk(chunk, random);
    rebuildChunk(chunk);
    return;
  }

  function ground(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
  ) {
    chunk.ground.push([x, y, z, w, h, d, color]);
  }

  // Земля

  ground(
    x0 + 16,
    -0.25,
    z0 + 16,
    32,
    0.45,
    32,
    random() > 0.5 ? 0x897a44 : 0x817644,
  );

  // Дороги

  ground(x0 + 4, -0.025, z0 + 16, 8, 0.07, 32, 0x494649);

  ground(x0 + 20, -0.025, z0 + 4, 24, 0.07, 8, 0x494649);

  // Изношенные пешеходные переходы
  if ((cx + cz) % 2 === 0)
    for (let i = 0; i < 7; i++)
      ground(x0 + 9, 0.023, z0 + 0.96 + i, 1.55, 0.02, 0.49, 0xa79e85);
  for (let i = 0; i < 6; i++) {
    ground(x0 + 0.35, 0.025, z0 + 10 + i * 4, 0.08, 0.015, 3.88, 0xb7af94);
    ground(x0 + 7.65, 0.025, z0 + 10 + i * 4, 0.08, 0.015, 3.88, 0xb7af94);
  }
  // Дорожная разметка

  for (let i = 10; i < 32; i += 5) {
    ground(x0 + 4, 0.02, z0 + i, 0.14, 0.025, 2, 0xe6c66b);

    ground(x0 + i, 0.02, z0 + 4, 2, 0.025, 0.14, 0xe6c66b);
  }

  // Тротуар

  ground(x0 + 8.6, 0.02, z0 + 20, 1.2, 0.12, 24, 0x979b90);

  ground(x0 + 20.6, 0.02, z0 + 8.6, 22.8, 0.12, 1.2, 0x979b90);

  // Пиксельная трава

  for (let i = 0; i < 70; i++) {
    let x = x0 + 9 + random() * 22;
    let z = z0 + 9 + random() * 22;

    ground(
      x,
      0.015,
      z,
      0.3 + random(),
      0.055,
      0.3 + random(),
      random() > 0.5 ? 0xb29a50 : 0x727038,
    );
  }

  // Дополнительные детали используют отдельную последовательность.
  const detail = seeded(cx + 43, cz - 91);
  for (let i = 0; i < 165; i++) {
    const x = detail() * 32,
      z = detail() * 32;
    if (x < 8 || z < 8) {
      ground(
        x0 + x,
        0.016,
        z0 + z,
        0.05 + detail() * 0.35,
        0.01,
        0.04 + detail() * 0.3,
        detail() < 0.5 ? 0x524f50 : 0x39393b,
      );
    } else if (x > 9 && z > 9) {
      ground(
        x0 + x,
        0.1,
        z0 + z,
        0.09,
        0.13 + detail() * 0.31,
        0.11,
        detail() < 0.6 ? 0xa38536 : 0xdbb859,
      );
    }
  }
  for (let i = 0; i < 16; i++) {
    ground(x0 + 8.08, 0.12, z0 + 9 + i * 1.48, 0.21, 0.23, 1.43, 0xac9f87);
    ground(x0 + 9 + i * 1.48, 0.12, z0 + 8.08, 1.43, 0.23, 0.21, 0xac9f87);
  }
  let objectIndex = 0;

  const placed: Point[] = [];
  function addObject(
    type: string,
    x: number,
    z: number,
    w: number,
    d: number,
    hp: number,
    color: number,
    height: number,
  ) {
    const id = key + ":" + objectIndex++;

    if (type === "crate" && Math.hypot(x - centerX, z - centerZ) < 2) {
      x = centerX + (x < centerX ? -3 : 3);
    }
    placed.push({ x, z });
    if (destroyed.has(id)) return;

    chunk.objects.push({
      id,
      type,
      x,
      z,
      w,
      d,
      hp,
      maxHp: hp,
      color,
      height,
      chunk,
    });
  }

  // Дома без крыши для обзора сверху

  let centerX = x0 + 19.5;
  let centerZ = z0 + 19.5;

  const wallColor = wallColors[Math.floor(random() * wallColors.length)];

  const building = random() > 0.19 || (cx === 0 && cz === -1);

  if (building) {
    const half = 6;

    ground(centerX, 0.04, centerZ, 12.5, 0.12, 12.5, 0x987c5c);

    for (let i = -3; i <= 3; i++) {
      // Передняя стена с дверью

      if (i !== 0) {
        addObject(
          "wall",
          centerX + i * 2,
          centerZ + half,
          2,
          0.55,
          95,
          wallColor,
          2.35,
        );
      }

      // Задняя стена

      if (i !== 1) {
        addObject(
          "wall",
          centerX + i * 2,
          centerZ - half,
          2,
          0.55,
          95,
          wallColor,
          2.35,
        );
      }

      if (Math.abs(i) < 3) {
        addObject(
          "wall",
          centerX - half,
          centerZ + i * 2,
          0.55,
          2,
          95,
          wallColor,
          2.35,
        );

        if (i !== 0) {
          addObject(
            "wall",
            centerX + half,
            centerZ + i * 2,
            0.55,
            2,
            95,
            wallColor,
            2.35,
          );
        }
      }
    }

    addObject("door", centerX, centerZ + half, 1.9, 0.25, 65, 0x76563c, 2);
    addObject("door", centerX + 2, centerZ - half, 1.9, 0.25, 65, 0x76563c, 2);
    addObject("door", centerX + half, centerZ, 0.25, 1.9, 65, 0x76563c, 2);
    // Мебель и ящики

    for (let i = 0; i < 4; i++) {
      addObject(
        "crate",
        centerX + random() * 8 - 4,
        centerZ + random() * 8 - 4,
        1.15,
        1.15,
        35,
        0x9e6335,
        1.1,
      );
    }

    let lootId = key + ":loot";
    let lootType = random() > 0.5 ? "med" : "ammo";

    if (!collected.has(lootId) && !world.drops.some((d) => d.id === lootId)) {
      world.drops.push({
        x: centerX,
        z: centerZ,
        type: lootType,
        id: lootId,
        life: Infinity,
      });
    }
  }

  // Деревья и кусты

  for (let i = 0; i < 13; i++) {
    let x = x0 + 10 + random() * 20;
    let z = z0 + 10 + random() * 20;

    if (building && Math.abs(x - centerX) < 7.5 && Math.abs(z - centerZ) < 7.5)
      continue;

    let tree = random() > 0.32;

    addObject(
      tree ? "tree" : "bush",
      x,
      z,
      tree ? 0.8 : 1.1,
      tree ? 0.8 : 1.1,
      tree ? 55 : 15,
      tree ? 0x985424 : 0x527d39,
      tree ? 3 : 0.7,
    );
  }

  // Забор

  if (random() > 0.35) {
    for (let i = 0; i < 6; i++) {
      addObject(
        "fence",
        x0 + 11 + i * 2,
        z0 + 29,
        1.9,
        0.22,
        25,
        0x946944,
        1.1,
      );
    }
  }

  addObject("lamp", x0 + 8.65, z0 + 10, 0.32, 0.32, 75, 0x655f59, 5);
  if (cx === 0 && cz === -1)
    addObject("bus", 1.58, -6, 2.4, 7.8, 500, 0xb74925, 2.6);
  if ((cx === 4 && cz === -3) || (cx === 2 && cz === -5))
    addObject("mast", x0 + 9.4, z0 + 5, 2, 2, 700, 0xc43120, 12);
  for (let i = 0; i < 9; i++) {
    const x = x0 + 10 + detail() * 20,
      z = z0 + 10 + detail() * 20;
    if (Math.abs(x - centerX) < 8 && Math.abs(z - centerZ) < 8) continue;
    if (placed.some((o) => Math.hypot(x - o.x, z - o.z) < 2)) continue;
    addObject(i % 2 ? "pine" : "tree", x, z, 0.66, 0.66, 65, 0xac591d, 4);
  }

  // Припаркованные автомобили

  let carRoll = random();
  let carColor = carColors[Math.floor(random() * carColors.length)];

  if (carRoll < 0.52 && !generatedCars.has(key) && !(cx === 0 && cz === 0)) {
    createCar(x0 + 1.7, z0 + 16, carColor, random() > 0.5 ? 0 : Math.PI);

    generatedCars.add(key);
  }

  rebuildChunk(chunk);
}

export function rebuildChunk(chunk: Chunk) {
  const batch = chunk.batch;
  batch.begin();

  for (const g of chunk.ground)
    batch.box(
      ...(g as [number, number, number, number, number, number, number]),
    );

  for (const o of chunk.objects) {
    const { x, z, w, d, color, height } = o;

    if (o.type === "door") {
      if (world.openDoors.has(o.id)) {
        batch.box(x, 0.13, z, w, 0.06, d, 0xcaa661);
      } else {
        batch.box(x, 1, z, w, 2, d, color);
        batch.box(x, 2, z, w + 0.07, 0.11, d + 0.07, 0xddaa62);
        batch.box(x, 1, z, w + 0.03, 0.12, d + 0.03, 0x453531);
      }
    } else if (o.type === "bus") {
      const part = (
        dx: number,
        y: number,
        dz: number,
        a: number,
        b: number,
        c: number,
        col: number,
      ) => batch.box(x + dx, y, z + dz, a, b, c, col);
      part(0, 0.94, 0, 2.4, 1.15, 7.8, 0xb74925);
      part(0, 1.46, 0, 2.43, 0.25, 7.84, 0xecd699);
      part(0, 2, 0, 2.3, 0.96, 7.72, 0x25363d);
      part(0, 2.55, 0, 2.46, 0.21, 7.9, 0xcbbb95);
      for (let i = -3; i <= 3; i++) part(0, 2, i * 1.25, 2.4, 1, 0.1, 0xd4bc83);
      for (const side of [-1, 1]) {
        for (const axle of [-2.5, 2.5]) {
          part(side * 1.13, 0.49, axle, 0.36, 0.95, 0.95, 0x201e1c);
          part(side * 1.29, 0.49, axle, 0.12, 0.42, 0.42, 0x696657);
        }
        part(side * 0.91, 0.86, 3.94, 0.37, 0.22, 0.07, 0xf6c769);
        part(0, 0.44, side * 3.96, 2.47, 0.24, 0.14, 0x424139);
        part(0, 2.72, side * 1.8, 1.4, 0.15, 1, 0x897f69);
      }
      part(0, 0.91, 3.94, 1.2, 0.46, 0.08, 0x292b27);
      for (let i = 0; i < 4; i++)
        part(0, 0.76 + i * 0.1, 4, 1.2, 0.04, 0.05, 0x959381);
    } else if (o.type === "mast") {
      for (let j = 0; j < 8; j++) {
        const r = 1 - j * 0.1,
          col = j % 2 ? 0xeee0bf : 0xb43222;
        batch.box(x, 1.5 * j + 0.1, z, r * 2, 0.14, r * 2, col);
        for (const a of [-1, 1])
          for (const b of [-1, 1])
            batch.box(
              x + a * (r - 0.1),
              1.5 * j + 0.8,
              z + b * (r - 0.1),
              0.16,
              1.5,
              0.16,
              col,
            );
      }
      batch.box(x, 12.2, z, 0.36, 0.42, 0.36, 0xff3d22);
    } else if (o.type === "lamp") {
      batch.box(x, 2.4, z, 0.15, 4.8, 0.15, 0x49453f);
      batch.box(x, 0.45, z, 0.34, 0.9, 0.34, 0x746e5f);
      batch.box(x - 0.8, 4.8, z, 1.76, 0.11, 0.14, 0x434340);
      batch.box(x - 1.6, 4.7, z, 0.88, 0.26, 0.4, 0x343432);
      batch.box(x - 1.6, 4.55, z, 0.76, 0.11, 0.34, 0xffd272);
    } else if (o.type === "pine") {
      batch.box(x, 1.7, z, 0.48, 3.4, 0.48, 0x513327);
      for (let j = 0; j < 5; j++) {
        const size = 2.8 - j * 0.52;
        batch.box(
          x,
          1.65 + j * 0.84,
          z,
          size,
          0.99,
          size,
          [0x253e2b, 0x304e32, 0x375733, 0x45653a, 0x526d3e][j],
        );
      }
    } else if (o.type === "tree") {
      batch.box(x, 1, z, 0.65, 2, 0.65, 0x6d492e);
      batch.box(x, 2.35, z, 2.4, 1.4, 2.4, color);
      batch.box(x, 3.2, z, 1.65, 1, 1.65, 0xc47b23);
      batch.box(x, 3.85, z, 0.9, 0.5, 0.9, 0xe3aa38);
    } else if (o.type === "bush") {
      batch.box(x, 0.4, z, 1.4, 0.75, 1.2, color);
      batch.box(x, 0.85, z, 0.85, 0.35, 0.8, 0x6b9346);
    } else if (o.type === "wall") {
      let damaged = o.hp < o.maxHp * 0.5;

      batch.box(x, height / 2, z, w, height, d, damaged ? 0x78695e : color);

      batch.box(x, height + 0.09, z, w + 0.05, 0.18, d + 0.05, 0x66574c);

      batch.box(x, 0.27, z, w + 0.03, 0.4, d + 0.03, 0x756f65);

      if (damaged) {
        batch.box(x, 1.3, z, w + 0.07, 0.18, d + 0.07, 0x463d37);
      }
    } else if (o.type === "crate") {
      batch.box(x, 0.55, z, w, 1.1, d, color);

      batch.box(x, 0.55, z, w + 0.04, 0.16, d + 0.04, 0x5f4229);

      batch.box(x, 1.12, z, 0.2, 0.08, d, 0xc38d58);
    } else if (o.type === "fence") {
      batch.box(x, 0.55, z, 0.2, 1.1, 0.22, color);
      batch.box(x, 0.8, z, w, 0.18, 0.22, color);
      batch.box(x, 0.35, z, w, 0.18, 0.22, color);
    }
  }

  batch.end();
  chunk.dirty = false;
}

export let lastCX = Infinity;
export let lastCZ = Infinity;

export function updateWorld() {
  let cx = Math.floor(world.player.x / CHUNK);
  let cz = Math.floor(world.player.z / CHUNK);

  if (cx !== lastCX || cz !== lastCZ) {
    lastCX = cx;
    lastCZ = cz;

    for (let x = cx - 1; x <= cx + 1; x++) {
      for (let z = cz - 1; z <= cz + 1; z++) {
        const key = x + "," + z;

        if (!chunks.has(key)) createChunk(x, z);
      }
    }

    for (const [key, chunk] of chunks) {
      let x = Math.floor(chunk.x0 / CHUNK);
      let z = Math.floor(chunk.z0 / CHUNK);

      if (Math.abs(x - cx) > 1 || Math.abs(z - cz) > 1) {
        chunk.batch.dispose();
        chunks.delete(key);
      }
    }

    world.drops = world.drops.filter(
      (d) => !d.id || dist(world.player, d) < 85,
    );
  }

  for (const chunk of chunks.values()) {
    if (chunk.dirty) rebuildChunk(chunk);
  }
}

// Столкновения
