import { campClearing } from "./region";
import { compoundFloor } from "./compoundPlan";
import { Material } from "@babylonjs/core/Materials/material";
import { civicPaver } from "./urbanPlan";
import { introCampGround } from "./episodeLayout";
import { rutAt } from "./ruts";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { scene, lowPower } from "./render";
import { terrain, cell, excavated, sites, townDistrictAt, shore } from "./region";
import { arable, containsField, fieldCell, fieldInCell, furrow, sample, seedKey } from "./scenery";
import { world } from "./state";
import { collected } from "./world";
import { grassMark } from "./grassMarks";
import { seeded, clamp } from "./math";
import { grassCount } from "../config/polish";
import { grassHeight, habitat, ridgeTone } from "./biomes";
import { budgetGrass, plantTile, type Card, type RankedPlant } from "./plantDesign";
import { supplyGrass, rebuildPlants } from "./plantLayer";
import type { Chunk } from "./types";
import { streetPatches } from "./streetSurfaces";
const earth = new StandardMaterial("earth", scene);
earth.maxSimultaneousLights = 6;
earth.transparencyMode=Material.MATERIAL_OPAQUE;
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
  const grit=noise>.96?13:noise<.04?-18:0;
  const grey=Math.max(121,Math.min(255,235+grit+Math.round(seams*6)+(noise-.5)*14));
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
  const mats:RankedPlant[]=[], accents:RankedPlant[]=[];
  const ridges:Array<{kind:"rock"|"snow";noise:number;patch:number;vertex:number}>=[];
  const plots = sites.filter(
    (s) => Math.max(Math.abs(s.x-c.x0-16),Math.abs(s.z-c.z0-16)) < Math.max(48,s.compound?s.radius+22:0),
  );
  const mesh = (c.land ??= new Mesh("hill", scene));
  mesh.alwaysSelectAsActiveMesh = true;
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
        t = c.corners[i*33+j] ??= terrain(x, z);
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
          p.kind === 0 && Math.abs(x - p.x - 14) < 4 && Math.abs(z - p.z) < 35 && t.edge > 0.6,
      );
      const pad = near < 6.6,
        road = t.road < 3.65 || strip;
      let y = t.h * clamp((near - 10) / 10, 0, 1);
      const camp=world.episode&&world.episode.step>=2?introCampGround(x,z):0;
      y*=1-camp;
      if (strip) y = 0;
      if (t.edge < 0 && road && t.street<=3.65) y = -.17;
      if (t.edge < 0 && !road) y = Math.max(-1.5, t.edge * 0.45);
      const rut=rutAt(x,z);
      y -= (excavated.get(cell(x, z)) ?? 0) + rut;
      const field = !pad&&!road&&!t.surface&&near>11&&arable(t) ? containsField(chunkField,x,z) : undefined;
      const cultivated = field && furrow(field,x,z);
      const kind=habitat({...t,h:y});
      if(!t.surface&&!pad&&!road&&(kind==="rock"||kind==="snow"))
        ridges.push({kind,noise:sample(seed,x,z,311),patch:t.patch,vertex:positions.length/3});
      const civic=t.surface==="courtyard"||t.surface==="plaza"||t.surface==="promenade"?t.surface:undefined;
      const urbanYard=t.edge>=0&&plots.some(p=>p.urban&&Math.max(Math.abs(x-p.x),Math.abs(z-p.z))<=p.radius+4);
      const complex=pad?plots.find(p=>p.compound&&Math.max(Math.abs(p.x-x),Math.abs(p.z-z))<=p.radius):undefined;
      const color = complex?.compound&&t.edge>=0?compoundFloor(complex,complex.compound,x,z):camp>.65&&!road&&t.edge>=0&&!civic ? (camp>.91?0x756950:0x6c714f) : rut>.036 && t.edge>0 && !road && !civic ? (rut>.17?0x4c3b2b:0x68523b) : grassMark(collected,cell(x,z))==="ash" ? (sample(seed,x,z,712)>.76?0x504438:sample(seed,x,z,713)>.55?0x302b29:0x3e3530) :
        t.campPath && camp<.55 && !pad ? 0x938063 :
        strip ? 0x484c52 :
        t.edge>=0 && (t.surface==="asphalt"||t.surface==="crossing") ? (t.road>2.9?0x5d5e5e:0x49494a) :
        t.edge>=0 && t.surface==="sidewalk" ? 0x868986 :
        t.edge>=0 && t.surface==="parkPath" ? 0x9e937a :
        t.edge>=0 && t.surface==="park" ? 0x617447 :
        civic ? civicPaver(x,z,civic) :
        urbanYard ? (pad?0x8e8d85:0x929084) : field
        ? field.crop === "wheat" ? (cultivated?0xa5834d:0x634737)
          : field.crop === "green" ? (cultivated?0x687845:0x4a482f)
          : (cultivated?0x94744e:0x685044)
        : pad
        ? 0x966944
        : road
          ? t.road>2.65 ? 0x626052 : 0x44464b
          : kind==="snow" ? 0xd9e4ed
          : t.edge < 1.6
            ? (t.edge<.55 ? 0x685544 : 0xad946b)
            : kind==="rock"
                ? 0x726963
                : kind==="marsh"
                  ? (t.edge<7&&t.patch<.16 ? 0x44493c : 0x405a47)
                  : t.forest > 0.12
                    ? 0x526848
                    : t.edge>2 && t.road>4.5 && y<5.6 ? 0x79834d : 0x8e794f;

      const patchTone = field ? (field.crop === "stubble" ? .12 : .06) : road || t.surface && t.surface!=="park" ? .045 : .18;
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
  const bounds={x0:c.x0,z0:c.z0,x1:c.x0+32,z1:c.z0+32};
  const district=townDistrictAt(c.x0+16,c.z0+16);
  if(district) {
    // All pavers and paint are part of the existing terrain draw call. Bridge
    // decks are uninterrupted dry surfaces over the independent water plane.
    const patches=streetPatches(district.streets,bounds,shore);
    for(const {x0,x1,z0,z1,kind} of patches){
      if(campClearing((x0+x1)/2,(z0+z1)/2))continue;
      const floor=kind==="bridgeEdge"?.17:kind==="deck"?.006:kind==="pavement"?.013:kind==="asphalt"?.002:kind==="seam"?.017:kind==="curb"?.021:.016;
      const tint=kind==="bridgeEdge"?0x909a98:kind==="deck"?0x65696a:kind==="pavement"?0x89857a:kind==="asphalt"?0x4d4d4c:kind==="seam"?0x696963:
        kind==="curb"?0xaaa18e:kind==="line"?0xc5ad7f:kind==="zebra"?0xd4cbb2:0xbcb19c;
      const start=positions.length/3;
      for(const [x,z] of [[x0,z0],[x1,z0],[x0,z1],[x1,z1]]){
        const depth=excavated.get(cell(x,z))??0;
        vertex(x,floor-depth,z,tint,.965+.07*sample(seed,x,z,417));
      }
      indices.push(start,start+1,start+2,start+2,start+1,start+3);
      if(kind==="bridgeEdge"){
        for(const [x,z] of [[x0,z0],[x1,z0],[x0,z1],[x1,z1]])
          vertex(x,.004-(excavated.get(cell(x,z))??0),z,0x646e6d,.95);
        for(const [a,b] of [[0,1],[1,3],[3,2],[2,0]])
          indices.push(start+a,start+b,start+a+4,start+b,start+b+4,start+a+4);
      }
    }
  }
  // Angular details share the terrain mesh. One seed-controlled cluster per
  // patch, not a row of cubes or a new draw call per rock.
  let rocks=0;
  const rockBudget=lowPower?22:47;
  for(let i=1;i<31&&rocks<rockBudget;i+=2) for(let j=1;j<31&&rocks<rockBudget;j+=2){
    const x=c.x0+i,z=c.z0+j,k=i*33+j;
    const t=c.groundSamples[i*32+j], y=positions[k*3+1];
    const kind=habitat({...t,h:y});
    if((kind!=="rock"&&kind!=="snow")||excavated.has(cell(x,z)))continue;
    const roll=sample(seed,x,z,782);
    if(roll< .86-Math.max(0,t.patch)*.13)continue;
    rocks++;
    const cx=x+.2+sample(seed,x,z,785)*.75, cz=z+.2+sample(seed,x,z,786)*.75;
    const slab=sample(seed,x,z,791);
    const size=.27+slab*.87+(slab>.93&&y>20?.82:0);
    const peak=size*(.35+sample(seed,x,z,783)*.51);
    const turn=sample(seed,x,z,784)*Math.PI*2;
    const at=positions.length/3, base=kind==="snow"?0x697b87:0x55575c;
    for(let n=0;n<5;n++){
      const a=turn+n*Math.PI*2/5;
      const r=size*(.69+.38*sample(seed,x,z,792+n));
      vertex(cx+Math.cos(a)*r,y-.07,cz+Math.sin(a)*r,base,.9);
    }
    for(let n=0;n<5;n++){
      const a=turn+n*Math.PI*2/5+.14;
      const r=size*(.48+.31*sample(seed,x,z,814+n));
      vertex(cx+Math.cos(a)*r,y+peak*(.51+sample(seed,x,z,822+n)*.20),
        cz+Math.sin(a)*r,kind==="snow"&&n%3!==0?0xc1ced3:base,1);
    }
    vertex(cx+size*.22,y+peak,cz-size*.13,kind==="snow"?0xe7eded:0x85858a,1);
    for(let n=0;n<5;n++){
      const next=(n+1)%5;
      indices.push(at+n,at+5+n,at+next,at+next,at+5+n,at+5+next,
        at+5+n,at+10,at+5+next);
    }
  }
  VertexData.ComputeNormals(positions, indices, normals);
  for (let i = 0; i < normals.length; i += 3)
    if (normals[i + 1] < 0) {
      normals[i] *= -1;
      normals[i + 1] *= -1;
      normals[i + 2] *= -1;
    }
  for(const entry of ridges){
    const c=ridgeTone(entry.kind,normals[entry.vertex*3+1],entry.noise,entry.patch);
    const i=entry.vertex*4;
    colors[i]=((c>>16)&255)/255;
    colors[i+1]=((c>>8)&255)/255;
    colors[i+2]=(c&255)/255;
  }
  for (let i = 0; i < 32; i++)
    for (let j = 0; j < 32; j++) {
      const k = i * 33 + j,
        x = c.x0 + i,
        z = c.z0 + j;
      if (
        (colors[k * 4 + 1] >= colors[k * 4] &&
          colors[k * 4 + 2] > colors[k * 4 + 1]) ||
        (excavated.has(cell(x, z))||rutAt(x+.5,z+.5)>.063||grassMark(collected,cell(x,z))==="ash")
      )
        continue;
      const t = c.groundSamples[i*32+j];
      if(t.campPath||world.episode&&world.episode.step>=2&&introCampGround(x+.5,z+.5)>.49)continue;
      if (
        t.edge < 0 || (t.surface && t.surface!=="park") ||
        t.road < 4 ||
        t.h > 6 ||
        plots.some(
          (p) => Math.max(Math.abs(x - p.x), Math.abs(z - p.z)) < p.radius + 2,
        )
      )
        continue;
      const field=arable(t)&&containsField(chunkField,x+.5,z+.5);
      const inRow=field&&furrow(field,x+.5,z+.5);
      const kind=habitat(t);
      if(kind==="snow"||kind==="rock") continue;
      const r0=sample(seed,x,z,581);
      if(!field&&kind!=="shore"&&t.road>5.05){
        const a=.27+sample(seed,x,z,582)*.46, b=.27+sample(seed,x,z,583)*.46;
        const y=(positions[k*3+1]*(1-a)+positions[(k+33)*3+1]*a)*(1-b)
          +(positions[(k+1)*3+1]*(1-a)+positions[(k+34)*3+1]*a)*b;
        const span=1.50+r0*.46+(kind==="marsh"?.18:0);
        const tint=kind==="marsh" ? (r0>.5?0x87a65b:0x688b51) :
          kind==="forest" ? (r0>.49?0x78914e:0x658449)
          : (r0>.74?0xa9a459:r0>.38?0x98a454:0x7d9952);
        mats.push({rank:sample(seed,x,z,584),card:{
          x:x+a,y:y+.126,z:z+b,width:span,height:span*.94,tint,
          rotation:r0*Math.PI*2,tilt:.10+(r0-.5)*.11,
          tile:kind==="marsh"?plantTile.marsh:plantTile.meadow,
        }});
      }
      const amount=t.surface==="park" ? .42 : field?(inRow?(field.crop==="stubble"?.75:lowPower?1.35:2.20):0)
        : grassCount(t.patch,rng(),t.wet,lowPower)*(kind==="marsh" ? (lowPower?.62:.52) : lowPower?.50:.37);
      const full=Math.floor(amount);
      const count=full+Number(rng()<amount-full);
      for(let n=0;n<count;n++){
        const a=rng(),b=rng(), r=rng();
        const h=field ? (.26+r*.37)*(field.crop==="stubble"?.52:1)
          : grassHeight(kind,r);
        const y=(positions[k*3+1]*(1-a)+positions[(k+33)*3+1]*a)*(1-b)
          +(positions[(k+1)*3+1]*(1-a)+positions[(k+34)*3+1]*a)*b;
        const tint=field ? (field.crop==="wheat"?0xd4ae63:field.crop==="green"?0x9dab62:0xb38852)
          : kind==="marsh" ? (r>.66?0x9ca86b:0x597950) : t.forest>.12 ? (r>.5?0x839658:0x70834a)
          : (r>.63?0xc1aa63:r>.31?0x9aa15d:0x829457);
        const angle=field ? (field.vertical?Math.PI/2:0)+r*.45 : r*Math.PI;
        const card:Card={
          x:x+a,y:y+h*.43,z:z+b,width:.53+r*.54,height:h*(field?1.11:1),
          tint,tile:(field&&field.crop!=="green")||(kind==="marsh"&&r>.66)?plantTile.wheat:plantTile.grass,
          rotation:angle,tilt:1.12+r*.30,
        };
        accents.push({card,rank:sample(seed,x,z,590+n*2)});
        if(!lowPower&&t.wet&&r>.65)
          accents.push({card:{...card,rotation:angle+1.26,width:card.width*.86,y:card.y+.03},
            rank:sample(seed,x,z,591+n*2)});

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
  supplyGrass(c,budgetGrass(mats,accents,lowPower));
  rebuildPlants(c);
}
