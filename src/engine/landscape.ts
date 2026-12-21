import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { scene, lowPower } from "./render";
import { terrain, cell, excavated, sites } from "./region";
import { seeded, clamp } from "./math";
import { grassCount } from "../config/polish";
import type { Chunk } from "./types";
const earth = new StandardMaterial("earth", scene);
earth.maxSimultaneousLights = 6;
earth.backFaceCulling = false;
earth.specularColor = Color3.Black();
export function landscape(c: Chunk) {
  const rng = seeded(c.x0 + 674, c.z0 - 521);
  const plots = sites.filter(
    (s) => Math.abs(s.x - c.x0 - 16) < 48 && Math.abs(s.z - c.z0 - 16) < 48,
  );
  const mesh = (c.land ??= new Mesh("hill", scene));
  const positions: number[] = [],
    colors: number[] = [],
    normals: number[] = [],
    indices: number[] = [];
  const vertex = (x: number, y: number, z: number, col: number, l: number) => {
    positions.push(x, y, z);
    colors.push(
      (((col >> 16) & 255) * l) / 255,
      (((col >> 8) & 255) * l) / 255,
      ((col & 255) * l) / 255,
      1,
    );
  };
  for (let i = 0; i <= 32; i++)
    for (let j = 0; j <= 32; j++) {
      const x = c.x0 + i,
        z = c.z0 + j,
        t = terrain(x, z);
      const near = plots.reduce(
        (m, p) =>
          Math.min(
            m,
            Math.max(Math.abs(x - p.x), Math.abs(z - p.z)) - p.radius + 6,
          ),
        100,
      );
      const strip = plots.some(
        (p) =>
          p.kind === 0 && Math.abs(x - p.x - 14) < 4 && Math.abs(z - p.z) < 24,
      );
      const pad = near < 6.6,
        road = t.road < 3.65 || strip;
      let y = t.h * clamp((near - 10) / 10, 0, 1);
      if (strip) y = 0;
      if (t.edge < 0 && !road) y = Math.max(-1.5, t.edge * 0.45);
      y -= excavated.get(cell(x, z)) ?? 0;
      const color = pad
        ? 0x966944
        : road
          ? 0x43424a
          : t.edge < 1.6
            ? 0xaf935e
            : y > 10
              ? 0xd9e4ed
              : y > 5
                ? 0x726963
                : t.wet
                  ? 0x485834
                  : t.forest > 0.12
                    ? 0x475332
                    : 0x9b803d;
      vertex(
        x,
        y - 0.025,
        z,
        color,
        (0.93 + 0.09 * Math.sin(x * 37 + z * 193)) * (1 + t.patch * 0.16),
      );
      if (i < 32 && j < 32) {
        const n = i * 33 + j;
        indices.push(n, n + 33, n + 1, n + 1, n + 33, n + 34);
      }
    }
  VertexData.ComputeNormals(positions, indices, normals);
  for (let i = 0; i < normals.length; i += 3)
    if (normals[i + 1] < 0) {
      normals[i] *= -1;
      normals[i + 1] *= -1;
      normals[i + 2] *= -1;
    }
  for (let i = 0; i < 32; i++)
    for (let j = 0; j < 32; j++) {
      const k = i * 33 + j,
        x = c.x0 + i,
        z = c.z0 + j;
      if (
        (colors[k * 4 + 1] >= colors[k * 4] &&
          colors[k * 4 + 2] > colors[k * 4 + 1]) ||
        excavated.has(cell(x, z))
      )
        continue;
      const t = terrain(x + 0.5, z + 0.5);
      if (
        t.edge < 0 ||
        t.road < 4 ||
        t.h > 6 ||
        plots.some(
          (p) => Math.max(Math.abs(x - p.x), Math.abs(z - p.z)) < p.radius + 2,
        )
      )
        continue;
      const count = grassCount(t.patch, rng(), t.wet, lowPower);
      for (let n = 0; n < count; n++) {
        const a = rng(),
          b = rng(),
          h = (0.14 + rng() * 0.33) * (t.wet ? 1.7 : 1);
        const y =
          (positions[k * 3 + 1] * (1 - a) + positions[(k + 33) * 3 + 1] * a) *
            (1 - b) +
          (positions[(k + 1) * 3 + 1] * (1 - a) +
            positions[(k + 34) * 3 + 1] * a) *
            b;
        const p = positions.length / 3,
          shade = t.wet ? 0x79824a : t.forest > 0.12 ? 0x91a148 : 0xe6b953;
        vertex(x + a - 0.045, y - 0.03, z + b, shade, 0.44);
        vertex(x + a + 0.045, y - 0.03, z + b, shade, 0.55);
        vertex(x + a + 0.09, y + h, z + b + 0.06, shade, 0.88 + rng() * 0.4);
        indices.push(p, p + 1, p + 2);
        normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
      }
    }
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.normals = normals;
  data.colors = colors;
  data.applyToMesh(mesh, true);
  mesh.material = earth;
  mesh.receiveShadows = true;
}
