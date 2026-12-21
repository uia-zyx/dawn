import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { scene, lowPower } from "./render";
import { terrain, cell, excavated, sites } from "./region";
import { arable, containsField, fieldCell, fieldInCell, furrow, sample, seedKey, vegetationLimits } from "./scenery";
import { world } from "./state";
import { seeded, clamp } from "./math";
import { grassCount } from "../config/polish";
import type { Chunk } from "./types";
const earth = new StandardMaterial("earth", scene);
earth.maxSimultaneousLights = 6;
earth.backFaceCulling = false;
earth.specularColor = Color3.Black();
const detail = new DynamicTexture("shared-ground-grain", 128, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
detail.wrapU=detail.wrapV=Texture.WRAP_ADDRESSMODE;
detail.anisotropicFilteringLevel=4;
const textureCtx=detail.getContext();
const pixels=textureCtx.getImageData(0,0,128,128);
for(let z=0;z<128;z++) for(let x=0;x<128;x++) {
  const tau=Math.PI*2/128;
  const seams=Math.sin(x*tau*5+Math.sin(z*tau*3)*1.3)*Math.cos(z*tau*4);
  const noise=sample(0xacc012,x,z,39);
  const grit=noise>.93?19:noise<.065?-29:0;
  const grey=Math.max(121,Math.min(255,230+grit+Math.round(seams*13)+(noise-.5)*12));
  const index=(z*128+x)*4;
  pixels.data[index]=pixels.data[index+1]=pixels.data[index+2]=grey;
  pixels.data[index+3]=255;
}
textureCtx.putImageData(pixels,0,0);
detail.update();
earth.diffuseTexture=detail;
export function landscape(c: Chunk) {
  const rng = seeded(c.x0 + 674, c.z0 - 521);
  const seed = seedKey(world.seed);
  const chunkField = fieldInCell(seed,Math.floor(c.x0/fieldCell),Math.floor(c.z0/fieldCell));
  const bladeLimit=lowPower?vegetationLimits.bladesLow:vegetationLimits.blades;
  let blades=0;
  const plots = sites.filter(
    (s) => Math.abs(s.x - c.x0 - 16) < 48 && Math.abs(s.z - c.z0 - 16) < 48,
  );
  const mesh = (c.land ??= new Mesh("hill", scene));
  const positions: number[] = [],
    colors: number[] = [],
    normals: number[] = [],
    indices: number[] = [],
    uvs: number[] = [];
  const vertex = (x: number, y: number, z: number, col: number, l: number) => {
    positions.push(x, y, z);
    uvs.push(x/8,z/8);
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
      const field = !pad&&!road&&near>11&&arable(t) ? containsField(chunkField,x,z) : undefined;
      const cultivated = field && furrow(field,x,z);
      const color = field
        ? field.crop === "wheat" ? (cultivated?0xa5834d:0x634737)
          : field.crop === "green" ? (cultivated?0x687845:0x4a482f)
          : (cultivated?0x94744e:0x685044)
        : pad
        ? 0x966944
        : road
          ? t.road>2.65 ? 0x626052 : 0x44464b
          : t.edge < 1.6
            ? (t.edge<.55 ? 0x685544 : 0xad946b)
            : y > 10
              ? 0xd9e4ed
              : y > 5
                ? 0x726963
                : t.wet
                  ? (t.edge<9&&t.patch<.16 ? 0x554838 : 0x3c5240)
                  : t.forest > 0.12
                    ? 0x4c6347
                    : 0x8e794f;

      const patchTone = field ? (field.crop === "stubble" ? .12 : .06) : road ? .065 : .18;
      vertex(
        x,
        y - 0.025,
        z,
        color,
        (.97 + .12 * sample(seed,x,z,8)) *
          (1+t.patch*patchTone) *
          (t.edge>=0&&t.edge<.8&&!road ? .85 : 1),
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
      const field=arable(t)&&containsField(chunkField,x+.5,z+.5);
      const inRow=field&&furrow(field,x+.5,z+.5);
      const count = field ? (inRow ? (lowPower?1:field.crop==="stubble"?1:4) : 0)
        : grassCount(t.patch, rng(), t.wet, lowPower);
      for (let n = 0; n < count && blades < bladeLimit; n++,blades++) {
        const a = rng(),
          b = rng(),
          h = field ? (.19 + rng()*.4)*(field.crop==="stubble"?.37:1)
            : (.16+rng()*.44)*(t.wet?1.38 : t.forest>.12?1.05:.75);
        const y =
          (positions[k * 3 + 1] * (1 - a) + positions[(k + 33) * 3 + 1] * a) *
            (1 - b) +
          (positions[(k + 1) * 3 + 1] * (1 - a) +
            positions[(k + 34) * 3 + 1] * a) *
            b;
        const p = positions.length / 3,
          shade = field ? field.crop === "wheat" ? 0xd7b873 : field.crop==="green" ? 0x9aab63 : 0xa58155
            : t.wet ? 0x6a8658 : t.forest > 0.12 ? 0x759347 : (n%3 ? 0xb69b57 : 0x7e8d49);
        const direction=field ? (field.vertical?Math.PI/2:0) : rng()*Math.PI;
        const dx=Math.cos(direction)*.07, dz=Math.sin(direction)*.07;
        vertex(x + a - dx, y - 0.03, z + b - dz, shade, 0.48);
        vertex(x + a + dx, y - 0.03, z + b + dz, shade, 0.58);
        vertex(x + a + dz*1.6, y + h, z + b - dx*1.6, shade, 0.9 + rng() * 0.28);
        indices.push(p, p + 1, p + 2);
        normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
      }
    }
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.normals = normals;
  data.colors = colors;
  data.uvs = uvs;
  data.applyToMesh(mesh, true);
  mesh.material = earth;
  mesh.receiveShadows = true;
}
