import { operationTarget } from "../systems/fieldOperations";
import { nearbyRoadStory } from "../systems/roadStories";
import { localGuide } from "../config/cityGuide";
import { activeOfficePoint, openingRoadPath } from "../systems/episode";
import { mission, routeArrow } from "../systems/expedition";
import { elevation, sites } from "./region";
import { dynamic } from "../engine/render";
import { dist } from "../engine/math";
import { chunks } from "../engine/world";
import { goal } from "../systems/radio";
import { world } from "../engine/state";
export const map = document.createElement("canvas");
export const ctx = map.getContext("2d")!;

const mapTiles = new WeakMap<import("./types").Chunk, HTMLCanvasElement>();
function mapTile(chunk:import("./types").Chunk) {
  const cached=mapTiles.get(chunk);
  if(cached)return cached;
  const tile=document.createElement("canvas");
  tile.width=tile.height=32;
  const paint=tile.getContext("2d")!, img=paint.createImageData(32,32);
  for(const [x,y,z,,height,depth,color] of chunk.ground){
    if(height!==3.2||depth!==1)continue;
    const i=Math.floor(x)-chunk.x0,j=Math.floor(z)-chunk.z0;
    if(i<0||i>31||j<0||j>31)continue;
    const k=(i+j*32)*4;
    if(img.data[k+3])continue; // the first entry per cell is its ground
    const base=y<-1.9?0x387491:color;
    img.data[k]=base>>16&255;
    img.data[k+1]=base>>8&255;
    img.data[k+2]=base&255;
    img.data[k+3]=255;
  }
  paint.putImageData(img,0,0);
  mapTiles.set(chunk,tile);
  return tile;
}
const decorTiles=new WeakMap<import("./types").Chunk,{count:number;tile:HTMLCanvasElement}>();
function mapDecor(chunk:import("./types").Chunk){
  const cached=decorTiles.get(chunk);
  if(cached&&cached.count===chunk.objects.length)return cached.tile;
  const tile=cached?.tile??document.createElement("canvas");
  // Include static vegetation/building icons once at local 2 pixels/metre,
  // then composite a single image per chunk with live markers on top.
  tile.width=tile.height=96;
  const paint=tile.getContext("2d")!;
  for(const o of chunk.objects){
    if(o.hp<=0||!["wall","tree","pine","bus"].includes(o.type))continue;
    paint.fillStyle=o.type==="wall"?"#ad9d83":"#416346";
    paint.fillRect((o.x-o.w/2-chunk.x0+8)*2,(o.z-o.d/2-chunk.z0+8)*2,Math.max(1.9,o.w*2),Math.max(1.9,o.d*2));
  }
  decorTiles.set(chunk,{count:chunk.objects.length,tile});return tile;
}
export function drawMap() {
  ctx.fillStyle = "#21342a";
  ctx.fillRect(0, 0, 160, 160);
  if (world.zone === 1) {
    ctx.fillStyle = "#bbb";
    ctx.fillText("НЕТ СИГНАЛА", 40, 80);
    return;
  }

  let scale = 2.1;

  const mx = (x: number) =>
    80 + (x - world.player.x) * scale * (world.zone === 4 ? -1 : 1);
  const mz = (z: number) => 80 + (z - world.player.z) * scale;

  ctx.imageSmoothingEnabled=false;
  // Crop and scale pre-painted terrain; markers and walls still update live.
  for (const chunk of chunks.values()) {
    if(Math.abs(chunk.x0+16-world.player.x)>55||Math.abs(chunk.z0+16-world.player.z)>55)continue;
    ctx.save();
    ctx.translate(mx(chunk.x0),mz(chunk.z0));
    if(world.zone===4)ctx.scale(-1,1);
    ctx.drawImage(mapTile(chunk),0,0,32*scale+.1,32*scale+.1);
    ctx.restore();
  }
  for(const chunk of chunks.values()){
    if(Math.abs(chunk.x0+16-world.player.x)>55||Math.abs(chunk.z0+16-world.player.z)>55)continue;
    ctx.save();ctx.translate(mx(chunk.x0-8),mz(chunk.z0-8));
    if(world.zone===4)ctx.scale(-1,1);
    ctx.drawImage(mapDecor(chunk),0,0,48*scale,48*scale);ctx.restore();
  }

  for (const p of sites)
    if (dist(p, world.player) < 38) {
      ctx.fillStyle = "#ede7cb";
      ctx.fillRect(mx(p.x) - 2, mz(p.z) - 2, 4, 4);
    }
  for (const car of world.cars) {
    if (car.hp <= 0 || dist(car, world.player) > 50) continue;

    ctx.fillStyle = "#67baff";
    ctx.fillRect(mx(car.x) - 2, mz(car.z) - 3, 5, 7);
  }

  if (world.lure && world.lure.until > world.elapsed) {
    ctx.strokeStyle = "#ef8cf5";
    ctx.beginPath();
    ctx.arc(mx(world.lure.x), mz(world.lure.z), 5, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (const d of world.drops) {
    ctx.fillStyle = "#ffdf59";
    ctx.fillRect(mx(d.x) - 1, mz(d.z) - 1, 3, 3);
  }

  for (const s of world.people) {
    ctx.fillStyle = s.hp <= 0 ? "#999" : s.hostile ? "#ff543b" : "#4cf3ba";
    ctx.fillRect(mx(s.x) - 2, mz(s.z) - 2, 5, 5);
  }
  for (const z of world.zombies) {
    if (z.hp <= 0 || world.floor > 1) continue;
    ctx.fillStyle = z.type === "tank" ? "#ff941d" : "#ff5252";
    ctx.fillRect(mx(z.x) - 2, mz(z.z) - 2, 4, 4);
  }

  ctx.save();
  ctx.translate(80, 80);
  ctx.rotate(-world.player.angle);

  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(0, 7);
  ctx.lineTo(-5, -5);
  ctx.lineTo(5, -5);
  ctx.closePath();
  ctx.fill();

  ctx.restore();

  ctx.strokeStyle = "#a0b8a3";
  ctx.strokeRect(0.5, 0.5, 159, 159);
}

// Интерфейс

export function marker() {
  const g = goal();
  if (!g || world.zone === 1) return;
  const opening=openingRoadPath();
  const guidance=opening?.length?localGuide(opening,world.player):undefined;
  if(guidance && guidance.offset<38 && guidance.line.length>1){
    const mapX=(x:number)=>80+(x-world.player.x)*2.1*(world.zone===4?-1:1);
    const mapZ=(z:number)=>80+(z-world.player.z)*2.1;
    ctx.save();
    ctx.beginPath();
    ctx.rect(2,2,156,156);
    ctx.clip();
    ctx.beginPath();
    const [start,...rest]=guidance.line;
    ctx.moveTo(mapX(start.x),mapZ(start.z));
    for(const p of rest)ctx.lineTo(mapX(p.x),mapZ(p.z));
    ctx.lineJoin="round";
    ctx.strokeStyle="#10252e";
    ctx.lineWidth=5.1;
    ctx.stroke();
    ctx.lineWidth=2.6;
    ctx.strokeStyle="#86e4f6";
    ctx.setLineDash([6,3]);
    ctx.stroke();
    ctx.restore();
  }
  const way = guidance?.cue ?? routeArrow();
  if (way && dist(way, g) > 12) {
    const dx = way.x - world.player.x,
      dz = way.z - world.player.z;
    const k = Math.min(2.1, 65 / Math.max(1, Math.abs(dx), Math.abs(dz)));
    ctx.strokeStyle = "#091d25";
    ctx.fillStyle = "#76dffc";
    ctx.beginPath();
    ctx.arc(
      80 + dx * k * (world.zone === 4 ? -1 : 1),
      80 + dz * k,
      5,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.stroke();
  }
  const dx = g.x - world.player.x,
    dz = g.z - world.player.z;
  const k = Math.min(2.1, 70 / Math.max(1, Math.abs(dx), Math.abs(dz)));
  ctx.save();
  ctx.translate(80 + dx * k * (world.zone === 4 ? -1 : 1), 80 + dz * k);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = "#ffbe36";
  ctx.fillRect(-5, -5, 10, 10);
  ctx.strokeStyle = "#181411";
  ctx.strokeRect(-5, -5, 10, 10);
  ctx.restore();
  const side=nearbyRoadStory(39);
  if(side){
    const x=80+(side.x-world.player.x)*2.1*(world.zone===4?-1:1);
    const z=80+(side.z-world.player.z)*2.1;
    ctx.fillStyle="#8ce5c5";
    ctx.strokeStyle="#132b25";
    ctx.beginPath();
    ctx.arc(x,z,4.4,0,Math.PI*2);
    ctx.fill();
    ctx.stroke();
  }
}
function storyBeacon(){
  const target=nearbyRoadStory(30);
  if(!target)return;
  const {x,z,s}=target;
  const before=dynamic.offset;
  dynamic.offset+=Math.max(0,elevation(x,z));
  const color=0x5e7568, edge=0x89d7ba;
  if(s.prop==="frame"){
    dynamic.box(x,.45,z,.17,.9,.16,0x645743);
    dynamic.box(x,.84,z,.58,.17,.13,edge);
  }else{
    dynamic.box(x,.29,z,.74,.58,.51,color);
    dynamic.box(x,.59,z,.79,.07,.55,0x505854);
    dynamic.box(x,.635,z,.35,.025,.07,edge);
    if(s.prop==="radio")dynamic.box(x-.28,.93,z,.044,.66,.05,0x8e998a);
  }
  dynamic.offset=before;
}
export function beacon() {
  storyBeacon();
  const g = goal();
  if (!g || dist(g, world.player) > 38) return;
  const { x, z } = g;
  const before = dynamic.offset;
  dynamic.offset += Math.max(0, elevation(x, z));
  const office = activeOfficePoint();
  if (office) {
    const n = 1.09 + 0.13 * Math.sin(world.elapsed * 2.7);
    for (let i = 0; i < 16; i++) {
      const angle = (Math.PI * i) / 8;
      dynamic.box(
        x + Math.sin(angle) * n,
        0.055,
        z + Math.cos(angle) * n,
        0.32,
        0.045,
        0.1,
        0x84e7be,
        angle,
      );
    }
    if (office.interior) {
      dynamic.box(x + 0.96, 0.58, z - 0.61, 0.78, 1.14, 0.86, 0x665643);
      dynamic.box(x + 0.94, 1.2, z - 0.55, 0.82, 0.13, 0.86, 0x776853);
      dynamic.box(x + 0.97, 1.58, z - 0.84, 0.66, 0.46, 0.18, 0x313d3b);
      dynamic.box(x + 0.97, 1.61, z - 0.731, 0.54, 0.32, 0.042, 0x7db995);
      dynamic.box(x + 0.96, 1.3, z - 0.43, 0.55, 0.055, 0.22, 0xc0ad8e);
    } else {
      dynamic.box(x + 0.58, 0.83, z - 0.31, 0.58, 1.61, 0.39, 0x536758);
      dynamic.box(x + 0.58, 1.42, z - 0.107, 0.41, 0.13, 0.035, 0xd4c08a);
    }
    dynamic.offset = before;
    return;
  }

  const gold = 0xffbc28;
  const m = mission();
  if (m) {
    const y = 0.1,
      color = [0x697956, 0x617b89, 0x987551][m.chapter];
    // Distinct props identifying an active search, crossing or relay.
    const operation=operationTarget(m);
    if(operation){
      const [kind]=operation.step;
      if(kind==="observe"||kind==="survey"||kind==="signal"){
        dynamic.box(x+.74,.74,z,.11,1.48,.11,0x444b49);
        dynamic.box(x+.74,1.35,z,.48,.29,.26,kind==="signal"?0x638d87:0x9aaa83);
        dynamic.box(x+.74,1.66,z,.06,.36,.06,0x8caba2);
      }else{
        dynamic.box(x+.71,.39,z,.73,.77,.62,0x605d4b);
        dynamic.box(x+.71,.79,z,.76,.08,.64,kind==="repair"?0x8c8881:0x92967a);
        dynamic.box(x+.71,.85,z+.08,.28,.05,.22,0xe6cf85);
      }
    } else if (m.task === "search") {
      for (const side of [-1, 1]) {
        dynamic.box(x + side * 2.7, y + 0.29, z, 0.64, 0.56, 0.63, color);
        dynamic.box(x + side * 2.7, y + 0.59, z, 0.68, 0.07, 0.66, 0x423629);
      }
    } else if (m.task === "cross") {
      for (const side of [-1, 1]) {
        dynamic.box(x + side * 2.6, y + 0.69, z, 0.1, 1.35, 0.13, 0x494138);
        dynamic.box(x + side * 2.6, y + 1.23, z, 0.41, 0.26, 0.12, color);
      }
    } else {
      dynamic.box(x + 2.7, y + 0.67, z - 0.75, 0.57, 1.32, 0.42, color);
      dynamic.box(x + 2.7, y + 1.67, z - 0.75, 0.049, 0.76, 0.049, 0x888173);
      dynamic.box(x + 2.7, y + 1.84, z - 0.75, 0.67, 0.06, 0.058, 0x888173);
    }
  }
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    dynamic.box(
      x + 1.6 * Math.sin(a),
      0.16,
      z + 1.6 * Math.cos(a),
      0.46,
      0.06,
      0.12,
      gold,
      a,
    );
  }
  if ("trace" in g && g.trace) {
    // Separate evidence stash: clothing, paper tag and dust on a low crate.
    dynamic.box(x, 0.12, z, 1.56, 0.1, 0.95, 0x554435, 0.15);
    dynamic.box(x - 0.28, 0.34, z + 0.09, 0.89, 0.34, 0.57, 0x745a42, 0.15);
    dynamic.box(x - 0.28, 0.52, z + 0.09, 0.92, 0.07, 0.63, 0x9b8054, 0.15);
    dynamic.box(x + 0.26, 0.21, z - 0.16, 0.44, 0.17, 0.57, 0x405e4e, -0.35);
    dynamic.box(x - 0.21, 0.568, z + 0.09, 0.36, 0.025, 0.46, 0xd7d1a2, 0.15);
    for (let i = 0; i < 3; i++)
      dynamic.box(
        x - 0.21,
        0.589,
        z + i * 0.06,
        0.23,
        0.012,
        0.02,
        0x6a6048,
        0.15,
      );
  } else {
    dynamic.box(x, 0.46, z, 1.3, 0.9, 0.7, 0x443f32);
    dynamic.box(x, 0.73, z + 0.36, 1, 0.2, 0.04, gold);
    dynamic.box(x - 0.48, 1.52, z, 0.05, 1.3, 0.05, 0x333333);
  }
  const y = 2.7 + 0.17 * Math.sin(world.elapsed * 3);
  for (let i = -3; i <= 3; i++)
    dynamic.box(
      x,
      y + i * 0.14,
      z,
      0.14 * (4 - Math.abs(i)),
      0.15,
      0.14 * (4 - Math.abs(i)),
      gold,
      world.elapsed,
    );
  dynamic.offset = before;
}
