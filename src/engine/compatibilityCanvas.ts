import { fireVisuals } from "./fireVisual";
import type { Camera } from "@babylonjs/core/Cameras/camera";
import { bodyVolumes, skinVolumes, dynamic, structures, scene, type VoxelBatch } from "./render";
import { chunks } from "./world";

type Pixel = [x: number, y: number, d: number];
type RGB = [number, number, number];
const canvas = document.querySelector<HTMLCanvasElement>(
  "#compatibility-canvas",
)!;
let target: CanvasRenderingContext2D | null = null;
let last = -Infinity;
type Project = (x: number, y: number, z: number) => Pixel | undefined;
export function showCompatibility(show: boolean) {
  canvas.hidden = !show;
  last = -Infinity;
}
const rgb = (r: number, g: number, b: number): RGB => [r, g, b];
function style(c: RGB, shade: number, depth: number, film: boolean) {
  // Scenes are still rendered from their real moving geometry and cameras.
  const fog = scene.fogColor,
    far = Math.max(0, depth - (film ? 0.46 : 0.28));
  const clarity = Math.max(
    0.15,
    1 - far * (film ? 0.56 : Math.min(3, scene.fogDensity * 48)),
  );
  return `rgb(${Math.round(c[0] * shade * clarity + fog.r * 255 * (1 - clarity))} ${Math.round(c[1] * shade * clarity + fog.g * 255 * (1 - clarity))} ${Math.round(c[2] * shade * clarity + fog.b * 255 * (1 - clarity))})`;
}
function polygon(
  ctx: CanvasRenderingContext2D,
  points: Pixel[],
  color: string,
) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++)
    ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
  ctx.fill();
}
type Box = { source: VoxelBatch; index: number; depth: number };
const faces = [
  [0, 1, 2, 3, 0.63],
  [4, 7, 6, 5, 1],
  [0, 4, 5, 1, 0.71],
  [1, 5, 6, 2, 0.81],
  [2, 6, 7, 3, 0.86],
  [3, 7, 4, 0, 0.76],
] as const;
function drawBox(
  ctx: CanvasRenderingContext2D,
  project: Project,
  box: Box,
  film: boolean,
) {
  const n = box.index,
    i = n * 16,
    j = n * 4,
    m = box.source.matrices,
    c = box.source.colors;
  const corner=(u:number,v:number,w:number)=>project(
    m[i+12]+(m[i]*u+m[i+4]*v+m[i+8]*w)/2,
    m[i+13]+(m[i+1]*u+m[i+5]*v+m[i+9]*w)/2,
    m[i+14]+(m[i+2]*u+m[i+6]*v+m[i+10]*w)/2,
  );
  const p = [
    corner(-1,-1,-1),corner(1,-1,-1),corner(1,-1,1),corner(-1,-1,1),
    corner(-1,1,-1),corner(1,1,-1),corner(1,1,1),corner(-1,1,1),
  ];
  if (p.some((v) => !v)) return;
  const points = p as Pixel[];
  if(box.source===bodyVolumes||box.source===skinVolumes){
    const xs=points.map(point=>point[0]),ys=points.map(point=>point[1]);
    const x=Math.min(...xs),y=Math.min(...ys);
    const w=Math.max(...xs)-x,h=Math.max(...ys)-y;
    if(w>0&&h>0){
      const base=rgb(c[j]*255,c[j+1]*255,c[j+2]*255);
      ctx.beginPath();
      ctx.roundRect(x,y,w,h,Math.min(w,h)*.35);
      ctx.fillStyle=style(base,.93,box.depth,film);
      ctx.fill();
    }
    return;
  }
  const sides = faces
    .map(([a, b, c, d, shade]) => ({
      points: [points[a], points[b], points[c], points[d]],
      shade,
    }))
    .sort(
      (a, b) =>
        b.points.reduce((n, p) => n + p[2], 0) -
        a.points.reduce((n, p) => n + p[2], 0),
    );
  const base = rgb(c[j] * 255, c[j + 1] * 255, c[j + 2] * 255);
  for (const side of sides)
    polygon(ctx, side.points, style(base, side.shade, box.depth, film));
}
export function paintCompatibility(camera: Camera, film: boolean) {
  const now = performance.now();
  if (now - last < 41) return;
  last = now;
  target ??= canvas.getContext("2d", { alpha: false });
  if (!target) return;
  const scale = Math.min(
    1,
    1152 / Math.max(1, innerWidth),
    800 / Math.max(1, innerHeight),
  );
  const w = Math.max(2, Math.round(innerWidth * scale)),
    h = Math.max(2, Math.round(innerHeight * scale));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = target;
  camera.getViewMatrix(true);
  camera.getProjectionMatrix(true);
  const a = camera.getTransformationMatrix().m;
  const project: Project = (x, y, z) => {
    const divide = x * a[3] + y * a[7] + z * a[11] + a[15];
    if (divide <= 0.07) return;
    return [
      (1 + (x * a[0] + y * a[4] + z * a[8] + a[12]) / divide) * w * 0.5,
      (1 - (x * a[1] + y * a[5] + z * a[9] + a[13]) / divide) * h * 0.5,
      (x * a[2] + y * a[6] + z * a[10] + a[14]) / divide,
    ];
  };
  ctx.fillStyle = `rgb(${scene.fogColor.r * 255} ${scene.fogColor.g * 255} ${scene.fogColor.b * 255})`;
  ctx.fillRect(0, 0, w, h);
  const boxes: Box[] = [];
  const add = (source: VoxelBatch) => {
    const m = source.matrices;
    for (let n = 0; n < source.count; n++) {
      const i = n * 16,
        x = m[i + 12],
        y = m[i + 13],
        z = m[i + 14];
      const p = project(x, y, z);
      const margin = film
        ? w
        : Math.max(
            56,
            Math.max(m[i + 5], Math.abs(m[i]), Math.abs(m[i + 10])) * 35,
          );
      if (
        !p ||
        p[0] < -margin ||
        p[0] > w + margin ||
        p[1] < -margin ||
        p[1] > h + margin ||
        p[2] < -1 ||
        p[2] > 1.05
      )
        continue;
      boxes.push({ source, index: n, depth: p[2] });
    }
  };
  if (!film) {
    for (const chunk of chunks.values()) {
      // Ground quads are the same streamed terrain used by collision/minimap.
      for (const tile of chunk.ground) {
        const [x, y, z, tw, th, td, c] = tile;
        if (th !== 3.2 || td !== 1 || tw !== 1) continue;
        const surface = y + th * 0.5,
          p = project(x, surface, z);
        if (!p || p[0] < -40 || p[0] > w + 40 || p[1] < -40 || p[1] > h + 40)
          continue;
        const poly = [
          project(x - 0.502, surface, z - 0.502),
          project(x + 0.502, surface, z - 0.502),
          project(x + 0.502, surface, z + 0.502),
          project(x - 0.502, surface, z + 0.502),
        ];
        if (poly.some((v) => !v)) continue;
        const base = rgb((c >> 16) & 255, (c >> 8) & 255, c & 255);
        polygon(ctx, poly as Pixel[], style(base, 1.04, p[2], false));
      }
      if(chunk.batch)add(chunk.batch);
    }
  }
  if (!film) add(structures);
  add(dynamic);
  add(bodyVolumes);
  add(skinVolumes);
  boxes.sort((a, b) => b.depth - a.depth);
  for (const box of boxes) drawBox(ctx, project, box, film);
  if(!film)for(const f of fireVisuals){
    const p=project(f.x,f.y,f.z),size=project(f.x+f.w*.5,f.y,f.z);
    if(!p||!size)continue;
    const r=Math.max(2,Math.abs(size[0]-p[0]));
    ctx.save();ctx.translate(p[0],p[1]);ctx.scale(1,f.h/Math.max(.1,f.w));
    const gradient=ctx.createRadialGradient(0,0,0,0,0,r);
    if(f.style===2){gradient.addColorStop(0,"#514a44aa");gradient.addColorStop(1,"#514a4400");}
    else if(f.style===1){gradient.addColorStop(0,"#a64c2188");gradient.addColorStop(1,"#ac4e1400");}
    else{gradient.addColorStop(0,"#fff3a8ee");gradient.addColorStop(.55,"#ff913ce0");gradient.addColorStop(1,"#ff6a1200");}
    ctx.fillStyle=gradient;ctx.fillRect(-r,-r,r*2,r*2);ctx.restore();
  }
}
