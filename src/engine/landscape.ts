import {finishPendingChunk} from "./pendingTireTracks";
import {tireTrackAt,tireTrackCell,tireTrackDepth} from "./tireTracks";
import {campGroundDetail} from "../config/campWardArt";
import { buildRoadCuts, cutCell, drapeLegacyRoadDecal, drapeRoad, roadCutAt, splitCutCell } from "./roadCutGrid";
import { chopRoadMark, drawRoadDamage } from "./roadDecay";
import { peaceful } from "../config/episode";
import { blendTone, reclaimCity } from "./urbanDecay";
import {qualityProfiles} from "../config/qualityProfiles";
import { EnvironmentSurface } from "./environmentSurface";
import { vegetationCover, vegetationPalette, tintSurface, mixSurface, surfaceWeights, type SurfaceWeights } from "./surfacePalette";
import { WetTerrain } from "./wetTerrain";
import { campClearing } from "./region";
import { compoundFloor } from "./compoundPlan";
import { Material } from "@babylonjs/core/Materials/material";
import { civicPaver } from "./urbanPlan";
import { episodeMap, introCampGround } from "./episodeLayout";
import { rutAt } from "./ruts";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
// Pre-register native GLSL before the first-frame WebGL readiness probe.
import "@babylonjs/core/Shaders/pbr.vertex";
import "@babylonjs/core/Shaders/pbr.fragment";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { winterSurface } from "../config/surfaceWinter";
import { scene, lowPower } from "./render";
import { authoredGroundHeight } from "./groundSurface";
import { groundNormal, groundTriangle, groundWinterMask } from "./groundProfile";
import { elevation, groundCorner, heights, terrain, cell, excavated, sites, townDistrictAt, shore, legacyRoadPaint, atBuilding } from "./region";
import { arable, containsField, fieldCell, fieldInCell, furrow, fieldRowProfile, sample, seedKey } from "./scenery";
import { world } from "./state";
import { collected, presentInfill } from "./world";
import { localInfill, isInfillBuilding } from "./urbanInfill";
import { ashCoverage, ashSurfaceAllowed, grassMark } from "./grassMarks";
import { seeded, clamp } from "./math";
import { grassCount } from "../config/polish";
import { grassHeight, habitat } from "./biomes";
import { budgetGrass, plantTile, type Card, type RankedPlant } from "./plantDesign";
import { supplyGrass, rebuildPlants, refreshGrass } from "./plantLayer";
import type { Chunk, RoadDecal } from "./types";
import { streetPatches } from "./streetSurfaces";
import { citySurface, citySurfaceSubtype, streetMaterial, urbanSurfaceWeights } from "./urbanMaterials";
import { cliffStone, stoneGeometry, type StoneKind } from "./stone";
const earth = new PBRMaterial("earth", scene);
new EnvironmentSurface(earth,"earth",lowPower);
new WetTerrain(earth);
earth.maxSimultaneousLights = 6;
earth.transparencyMode=Material.MATERIAL_OPAQUE;
earth.backFaceCulling = false;
earth.metallic = 0;
earth.roughness = .86;
earth.directIntensity = 1.15;
earth.specularIntensity = .85;
earth.environmentIntensity = .72;
earth.enableSpecularAntiAliasing = !lowPower;
const stoneCounts = new WeakMap<Chunk,number>();
export function syncStoneMeshes(c:Chunk) {
  const count=c.objects.reduce((n,prop)=>n+Number(prop.type==="rock"),0);
  if(count!==stoneCounts.get(c))landscape(c);
}
export function landscape(c: Chunk, tracksOnly=false, updateTrackPlants=true) {
  const rng = seeded(c.x0 + 674, c.z0 - 521);
  const seed = seedKey(world.seed);
  const district=townDistrictAt(c.x0+16,c.z0+16);
  const infillFloors=district?.infill?localInfill(district.infill,c.x0,c.z0).filter(p=>isInfillBuilding(p.kind)&&presentInfill(p)):[];
  const insideInfill=(x:number,z:number)=>infillFloors.some(p=>Math.abs(p.x-x)<p.w*.5+.35&&Math.abs(p.z-z)<p.d*.5+.35);
  const decay=district&&!peaceful(world.episode)&&!campClearing(c.x0+16,c.z0+16)?district.identity:undefined;
  const bounds={x0:c.x0,z0:c.z0,x1:c.x0+32,z1:c.z0+32};
  const cuts=buildRoadCuts(c.key,seed,decay?district:undefined,bounds,shore,campClearing);
  for(let i=0;i<32;i++)for(let j=0;j<32;j++){
    const x=c.x0+i,z=c.z0+j,k=x+","+z;
    // These zero-valued static cut cells request tessellation; the actual
    // mutable tire-height layer is independent of authored potholes.
    if(tireTrackCell(x,z)&&!cuts.has(k))cuts.set(k,new Float32Array(25));
  }
  const chunkField = fieldInCell(seed,Math.floor(c.x0/fieldCell),Math.floor(c.z0/fieldCell));
  const mats:RankedPlant[]=[], accents:RankedPlant[]=[], understory:RankedPlant[]=[];
  const ridges:Array<{kind:"rock"|"snow";patch:number;vertex:number}>=[];
  const plots = sites.filter(
    (s) => Math.max(Math.abs(s.x-c.x0-16),Math.abs(s.z-c.z0-16)) < Math.max(48,s.compound?s.radius+22:0),
  );
  const mesh = (c.land ??= new Mesh("hill", scene));
  mesh.alwaysSelectAsActiveMesh = false;
  const positions: number[] = [],
    colors: number[] = [],
    normals: number[] = [],
    indices: number[] = [],
    uvs: number[] = [], surface: number[] = [];
  const winter:number[]=[];
  const vertex = (x: number, y: number, z: number, col: number, l: number,
    masks:SurfaceWeights=surfaceWeights(), frost:readonly [number,number]=[0,0], ash=0) => {
    positions.push(x, y, z);
    surface.push(...masks);
    winter.push(...frost,ash);
    uvs.push((x+y*.52)/6.5,(z+y*.34)/6.5);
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
      const camp=world.episode&&world.episode.step>=2?introCampGround(x,z):0;
      const y=groundCorner(x,z);
      const rut=rutAt(x,z);
      const field = !pad&&!road&&!t.surface&&near>11&&arable(t) ? containsField(chunkField,x,z) : undefined;
      const cultivated = field ?fieldRowProfile(field,x,z):0;
      const kind=habitat({...t,h:y});
      if(!t.surface&&!pad&&!road&&(kind==="rock"||kind==="snow"))
        ridges.push({kind,patch:t.patch,vertex:positions.length/3});
      const civic=t.surface==="courtyard"||t.surface==="plaza"||t.surface==="promenade"?t.surface:undefined;
      const urbanYard=t.edge>=0&&plots.some(p=>p.urban&&Math.max(Math.abs(x-p.x),Math.abs(z-p.z))<=p.radius+4);
      const complex=pad?plots.find(p=>p.compound&&Math.max(Math.abs(p.x-x),Math.abs(p.z-z))<=p.radius):undefined;
      const burnable=ashSurfaceAllowed(road,pad||!!complex,t.edge,t.campPath,t.surface);
      const ash=burnable&&grassMark(collected,cell(x,z))==="ash";
      const scorch=burnable?ashCoverage(collected,x,z):0;
      const ordinary=!complex&&!pad&&!road&&!civic&&(!urbanYard||t.surface==="park")&&!field&&!ash&&rut<.036&&camp<.49;
      const prepared=camp>.65&&episodeMap&&!road&&t.edge>=0&&!civic?campGroundDetail(x-episodeMap.center.x,z-episodeMap.center.z):undefined;
      const cover=ordinary?vegetationCover(t,kind,near-6):prepared?.grass??0;
      const green=vegetationPalette(t,kind,cover);
      const color = complex?.compound&&t.edge>=0?compoundFloor(complex,complex.compound,x,z):prepared ? mixSurface(prepared.gravel?0x817b6a:0x756950,0x69784b,prepared.grass) : rut>.036 && t.edge>0 && !road && !civic ? (rut>.17?0x4c3b2b:0x68523b) : ash ? 0x756b5a :
        t.campPath && camp<.55 && !pad ? 0x938063 :
        strip ? 0x484c52 :
        t.edge>=0 && (t.surface==="asphalt"||t.surface==="crossing") ? (t.road>2.9?0x5d5e5e:0x49494a) :
        t.edge>=0 && t.surface==="sidewalk" ? 0xa2a093 :
        t.edge>=0 && t.surface==="parkPath" ? 0x9e937a :
        t.edge>=0 && t.surface==="park" ? green.ground :
        civic ? civicPaver(x,z,civic) :
        urbanYard ? (pad?0x8e8d85:0x929084) : field
        ? field.crop === "wheat" ? mixSurface(0x795e43,0x927752,cultivated)
          : field.crop === "green" ? mixSurface(0x5c563c,0x6f7547,cultivated)
          : mixSurface(0x755c45,0x8c704e,cultivated)
        : pad
        ? 0x966944
        : road
          ? t.road>2.65 ? 0x626052 : 0x44464b
          : kind==="snow" ? 0xd9e4ed
          : t.edge < 1.6
            ? mixSurface(mixSurface(0x79654e,0xad9878,clamp((t.edge+.05)/1.65,0,1)),green.ground,cover)
            : kind==="rock"
                ? 0x726963
                : ordinary ? green.ground : t.forest>.12?0x626044:0x85724d;

      const urbanKind=t.surface==="park"?0:citySurfaceSubtype(t.surface)||(road||strip?citySurface.asphalt:complex?citySurface.slab:urbanYard?citySurface.slab:0);
      const reclaim=decay&&urbanKind&&near>7.5&&!ash&&camp<.28&&!t.campPath
        ?reclaimCity(seed,decay,t,x,z):0;
      const reclaimedColor=reclaim>0?blendTone(color,blendTone(0x736e4f,0x596c43,reclaim),reclaim*.52):color;
      const patchTone = field ? (field.crop === "stubble" ? .19 : .12) : road || t.surface && t.surface!=="park" ? .045 : .18;
      vertex(
        x,
        y - 0.025,
        z,
        reclaimedColor,
        (scorch>.95 ? 1 : 1 + (sample(seed,x,z,8)-.5)*.09*(1-cover)) *
          (1+t.patch*patchTone*(1-cover*.8)) *
          (t.edge>=0&&t.edge<.8&&!road ? .85 : 1),
        prepared?surfaceWeights(cover,prepared.gravel?.50:.12):urbanKind&&t.edge>=0?urbanSurfaceWeights(urbanKind):surfaceWeights(cover,ordinary&&(kind==="rock"||kind==="snow")?1:0,
          road||strip||civic||urbanYard||t.surface&&t.surface!=="park"&&t.surface!=="parkPath"?1:0),
        winterSurface(y,t.snowline,!!t.massif),scorch,
      );
      if (i < 32 && j < 32 && !cutCell(cuts,x,z)) {
        const n = i * 33 + j;
        indices.push(n, n + 33, n + 1, n + 1, n + 33, n + 34);
      }
    }
  // Keep the 1m terrain lattice elsewhere; only scar cells replace
  // the old two flat triangles, so no intact terrain hides the depression.
  for(let i=0;i<32;i++)for(let j=0;j<32;j++){
    const x=c.x0+i,z=c.z0+j,k=i*33+j;
    if(!cutCell(cuts,x,z))continue;
    splitCutCell(x,z,points=>{
      const start=positions.length/3;
      for(const p of points){
        const u=p.x-x,v=p.z-z;
        const mix=(samples:number[],factor:number,offset:number)=>groundTriangle(samples[k*factor+offset],samples[(k+33)*factor+offset],samples[(k+1)*factor+offset],samples[(k+34)*factor+offset],u,v);
        const [depth,wear,road]=tireTrackAt(p.x,p.z);
        const y=mix(positions,3,1)-roadCutAt(p.x,p.z)-depth;
        const clean=[0,1,2].reduce((n,l)=>(n<<8)|Math.max(0,Math.min(255,Math.round(mix(colors,4,l)*255))),0);
        const color=mixSurface(clean,road?0x363639:0x58452d,Math.min(.86,wear*1.25));
        const masks=[0,1,2,3].map(l=>mix(surface,4,l)) as SurfaceWeights;
        if(!road&&wear>0){const transfer=masks[0]*Math.min(1,wear*1.35);masks[0]-=transfer;masks[3]+=transfer;}
        vertex(p.x,y,p.z,color,1,masks,[mix(winter,3,0),mix(winter,3,1)],mix(winter,3,2));
      }
      indices.push(start,start+1,start+2);
    });
  }
  // Road paint and its old asphalt wear patches belong to the existing
  // terrain mesh, with the exact same triangle interpolation and mutable
  // grooves. Urban street slabs and bridges keep their own path; legacy
  // solid decks continue the same route dashes at their existing deck top.
  const bridgeDeck=new Map((c.legacyBridge??[]).map(p=>[cell(p.x,p.z),p.style]));
  const drawDecal=(decal:RoadDecal,legacy:boolean)=>{
    const a=Math.sin(decal.angle),b=Math.cos(decal.angle),w=decal.width*.5,l=decal.length*.5;
    const poly=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>({x:decal.x+u*w*b+v*l*a,z:decal.z-u*w*a+v*l*b}));
    drapeLegacyRoadDecal(poly,bounds,cuts,(points,x,z)=>{
      const t=c.groundSamples[(x-c.x0)*32+z-c.z0],bridge=legacy&&t&&t.edge<0?bridgeDeck.get(cell(x,z)):undefined;
      if(!t||(t.edge<0&&(bridge===undefined||bridge===0))||excavated.has(cell(x,z)))return;
      if(legacy&&bridge===undefined){
        if(t.road>=3.6||t.surface||t.campPath||atBuilding({x:x+.5,z:z+.5})||insideInfill(x+.5,z+.5)||
          plots.some(p=>p.kind===0&&Math.abs(x+.5-p.x-14)<4&&Math.abs(z+.5-p.z)<35&&t.edge>.6))return;
      }
      if(decal.paint&&points.some(p=>roadCutAt(p.x,p.z)>.065))return;
      const at=positions.length/3, masks=urbanSurfaceWeights(decal.paint?citySurface.paint:citySurface.asphalt);
      for(const p of points){
        const [,wear]=tireTrackAt(p.x,p.z);
        const color=decal.paint?mixSurface(decal.color,0x77736a,Math.min(.7,wear*.8)):decal.color;
        // 9–14 mm above the actual rendered terrain, not a 55 mm tall cube.
        vertex(p.x,bridge===undefined?elevation(p.x,p.z)-.025+(decal.paint?.014:.009):.094,p.z,color,1,masks);
      }
      for(let i=1;i+1<points.length;i++)indices.push(at,at+i,at+i+1);
    });
  };
  // Only genuinely sloped peripheral public lots need draping. The
  // already-flat city pads still use their original cheap thin boxes.
  for(const pad of c.cityPaving??[]){
    const poly=[{x:pad.x-pad.w*.5,z:pad.z-pad.d*.5},{x:pad.x+pad.w*.5,z:pad.z-pad.d*.5},
      {x:pad.x+pad.w*.5,z:pad.z+pad.d*.5},{x:pad.x-pad.w*.5,z:pad.z+pad.d*.5}];
    const masks=pad.turf?surfaceWeights(.85):urbanSurfaceWeights(citySurface.slab);
    drapeLegacyRoadDecal(poly,bounds,cuts,(points,x,z)=>{
      if(excavated.has(cell(x,z)))return;
      const at=positions.length/3;
      for(const p of points)vertex(p.x,elevation(p.x,p.z)+pad.height,p.z,pad.color,1,masks);
      for(let i=1;i+1<points.length;i++)indices.push(at,at+i,at+i+1);
    });
  }
  for(const decal of c.roadDecals??[])drawDecal(decal,false);
  for(const decal of legacyRoadPaint(bounds.x0,bounds.z0,bounds.x1,bounds.z1))drawDecal(decal,true);
  if(district) {
    // All pavers and paint are part of the existing terrain draw call. Bridge
    // decks are uninterrupted dry surfaces over the independent water plane.
    const intact=streetPatches(district.streets,bounds,shore);
    const patches=decay?intact.flatMap(p=>shore((p.x0+p.x1)*.5,(p.z0+p.z1)*.5)>3.2?chopRoadMark(p,seed):[p]):intact;
    for(const {x0,x1,z0,z1,kind} of patches){
      if(campClearing((x0+x1)/2,(z0+z1)/2))continue;
      const floor=kind==="bridgeEdge"?.17:kind==="deck"?.006:kind==="pavement"?.013:kind==="asphalt"?.002:kind==="seam"?.017:kind==="curb"?.021:.016;
      const {tint,subtype}=streetMaterial[kind];
      const start=positions.length/3;
      const paint=kind==="line"||kind==="zebra"||kind==="joint";
      const corners=[{x:x0,z:z0},{x:x1,z:z0},{x:x1,z:z1},{x:x0,z:z1}];
      const emit=(points:{x:number;z:number}[],cut:boolean)=>{
        if(paint&&cut&&points.some(p=>roadCutAt(p.x,p.z)>.065))return;
        const at=positions.length/3;
        for(const {x,z} of points){
          const drift=decay&&["asphalt","pavement","curb","seam"].includes(kind)?
            sample(seed,Math.floor(x/8),Math.floor(z/8),9354)*.26:0;
          const depth=excavated.get(cell(x,z))??0;
          const [_,wear]=kind==="deck"?[0,0]:tireTrackAt(x,z);
          const base=drift?blendTone(tint,0x665e48,drift):tint;
          vertex(x,floor+(cut?elevation(x,z):-depth),z,
            paint?mixSurface(base,0x77736a,Math.min(.7,wear*.8)):mixSurface(base,0x292b2d,Math.min(.78,wear*1.3)),
            .965+.07*sample(seed,x,z,417),urbanSurfaceWeights(subtype));
        }
        for(let i=1;i+1<points.length;i++)indices.push(at,at+i,at+i+1);
      };
      if(kind==="bridgeEdge"){
        // Retain original corner ordering for the matching vertical face.
        const panel=[corners[0],corners[1],corners[3],corners[2]];
        for(const {x,z} of panel)vertex(x,floor-(excavated.get(cell(x,z))??0),z,tint,1,urbanSurfaceWeights(subtype));
        indices.push(start,start+1,start+2,start+2,start+1,start+3);
      }else if(kind==="deck"||!cuts.size)emit(corners,false);
      else drapeRoad(corners,cuts,emit);
      if(kind==="bridgeEdge"){
        for(const [x,z] of [[x0,z0],[x1,z0],[x0,z1],[x1,z1]])
          vertex(x,.004-(excavated.get(cell(x,z))??0),z,0x646e6d,.95,urbanSurfaceWeights(citySurface.deck));
        for(const [a,b] of [[0,1],[1,3],[3,2],[2,0]])
          indices.push(start+a,start+b,start+a+4,start+b,start+b+4,start+a+4);
      }
    }
    if(decay)for(const layer of drawRoadDamage(seed,district,bounds,intact,shore)){
      if(layer.scrub){
        const {x,z}=layer.scrub;
        if(!insideInfill(x,z)&&!campClearing(x,z)&&!excavated.has(cell(x,z))&&grassMark(collected,cell(x,z))!=="ash"){
          const q=sample(seed,x,z,10134),h=.21+q*.22;
          accents.push({card:{x,z,y:.036-roadCutAt(x,z)+h*.45,width:.46+q*.17,height:h,rotation:q*Math.PI*2,
            tilt:1.28,tile:plantTile.grass,tint:q>.44?0x758253:0x656840},rank:q*.73});
        }
        continue;
      }
      if(layer.vertices.some(p=>campClearing(p.x,p.z)))continue;
      drapeRoad(layer.vertices,cuts,(points,cut)=>{
        const start=positions.length/3;
        for(const {x,z} of points)
          vertex(x,layer.height+(cut?elevation(x,z):-(excavated.get(cell(x,z))??0)),z,layer.color,
            .96+.096*sample(seed,x,z,10124),urbanSurfaceWeights(layer.cover));
        for(let j=1;j+1<points.length;j++)indices.push(start,start+j,start+j+1);
      });

    }
  }
  // Large stones reuse their old collision/HP object, but geometry joins
  // the terrain draw call; neither meadow rocks nor scree create meshes.
  const groundY=(x:number,z:number)=>{
    const u=clamp(x-c.x0,0,31.999),v=clamp(z-c.z0,0,31.999);
    const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=(i*33+j)*3+1;
    const nw=positions[k],ne=positions[k+99],sw=positions[k+3],se=positions[k+102];
    return groundTriangle(nw,ne,sw,se,a,b)-roadCutAt(x,z)-tireTrackDepth(x,z);
  };
  const groundVertices=positions.length;
  const boulder=(x:number,z:number,rx:number,rz:number,h:number,kind:StoneKind)=>{
    const at=positions.length/3, base=groundY(x,z);
    const t=terrain(x,z), snow=winterSurface(base,t.snowline,!!t.massif);
    const rock=stoneGeometry(seed,x,z,rx,rz,h,kind==="snow"?"scree":kind,lowPower);
    for(let i=0;i<rock.vertices.length;i++){
      const [dx,dy,dz,col]=rock.vertices[i];
      const y=dy<0?Math.min(base,groundY(x+dx,z+dz)):base;
      const upper=clamp((dy/h-.33)/.49,0,1);
      vertex(x+dx,y+dy,z+dz,col,1,surfaceWeights(0,1,0),[snow[0]*upper,snow[1]*upper]);
      const uv=2*(at+i);
      uvs[uv]=rock.uvs[i*2];uvs[uv+1]=rock.uvs[i*2+1];
    }
    for(const idx of rock.triangles)indices.push(at+idx);
  };
  let meadow=0;
  for(const rock of c.objects)if(rock.type==="rock"){
    boulder(rock.x,rock.z,rock.w*.58,rock.d*.57,rock.height,"meadow");
    meadow++;
  }
  stoneCounts.set(c,meadow);
  let rocks=0;
  const rockBudget=lowPower?18:35;
  for(let i=1;i<31&&rocks<rockBudget;i+=2)for(let j=1;j<31&&rocks<rockBudget;j+=2){
    const x=c.x0+i,z=c.z0+j,k=i*33+j;
    const t=c.groundSamples[i*32+j],y=positions[k*3+1];
    const kind=habitat({...t,h:y});
    if((kind!=="rock"&&kind!=="snow")||excavated.has(cell(x,z)))continue;
    const roll=sample(seed,x,z,782);
    if(roll<.87-Math.max(0,t.patch)*.14)continue;
    const cx=x+.2+sample(seed,x,z,785)*.75,cz=z+.2+sample(seed,x,z,786)*.75;
    const slab=sample(seed,x,z,791);
    const size=.21+slab*.74+(slab>.885&&y>20?.42:0);
    const stretch=.68+sample(seed,x,z,804)*.53;
    const face=size*(.35+sample(seed,x,z,783)*.56);
    boulder(cx,cz,size,stretch*size,face,kind==="snow"?"snow":"scree");
    rocks++;
  }
  // Small natural clods and embedded pebbles share the land mesh. A
  // fixed budget is independent of grass density, travel or draw distance.
  // They are purely surface detail (under a boot/tire), not new colliders.
  let clods=0;
  const clodBudget=lowPower?14:38;
  for(let i=1;i<31&&clods<clodBudget;i+=2)for(let j=1;j<31&&clods<clodBudget;j+=2){
    const t=c.groundSamples[i*32+j],x=c.x0+i,z=c.z0+j,k=i*33+j;
    if(insideInfill(x+.5,z+.5)||t.edge<.55||t.road<4.2||t.campPath||t.surface&&t.surface!=="park"||campClearing(x,z)||
      excavated.has(cell(x,z))||rutAt(x,z)>.065||tireTrackAt(x,z)[1]>.10||
      plots.some(p=>Math.max(Math.abs(x-p.x),Math.abs(z-p.z))<p.radius+1.6))continue;
    const ash=grassMark(collected,cell(x,z))==="ash",cover=surface[k*4]??0;
    const roll=sample(seed,x,z,11941);
    // Exposed ground gets most of the relief; grass still has occasional
    // grey pebbles and dark earth visible between clumps.
    if(roll< (ash?.69:.79+cover*.12))continue;
    const cx=x+.25+.5*sample(seed,x,z,11942),cz=z+.25+.5*sample(seed,x,z,11943);
    const radius=.07+Math.pow(sample(seed,x,z,11944),1.25)*.21;
    const pebble=sample(seed,x,z,11945)>.48, y=groundY(cx,cz),h=radius*(pebble?.62:.35);
    const col=pebble?mixSurface(0x64645b,0x9d9986,roll):mixSurface(ash?0x433d33:0x68513a,0x8e785b,roll*.72);
    // Tiny protrusions use exactly the winter channels of their terrain
    // cell instead of naked brown soil/stone in a snowy patch. The existing
    // slope-dependent PBR snow lobe handles the sides and top; no new
    // geometry, texture, or terrain sampling is needed.
    const frost=groundWinterMask(winter,k,cx-x,cz-z);
    const masks=pebble?surfaceWeights(0,1,0):surfaceWeights();
    const at=positions.length/3,turn=roll*Math.PI*2;
    for(let n=0;n<6;n++){
      const angle=turn+n*Math.PI/3,spread=radius*(.76+sample(seed,x,z,11950+n)*.44);
      const px=cx+Math.cos(angle)*spread,pz=cz+Math.sin(angle)*spread*.72;
      vertex(px,groundY(px,pz)-.01,pz,col,1,masks,frost);
    }
    for(let n=0;n<6;n++){
      const angle=turn+n*Math.PI/3,spread=radius*.47;
      vertex(cx+Math.cos(angle)*spread,y+h*(.64+.24*sample(seed,x,z,11960+n)),cz+Math.sin(angle)*spread*.72,
        col,1,masks,frost);
    }
    vertex(cx,y+h,cz,col,1,masks,frost);
    for(let n=0;n<6;n++){const q=(n+1)%6;indices.push(at+n,at+q,at+6+n,at+q,at+6+q,at+6+n,at+6+n,at+6+q,at+12);}
    clods++;
  }
  VertexData.ComputeNormals(positions, indices, normals);
  for (let i = 0; i < groundVertices; i += 3)
    if (normals[i + 1] < 0) {
      normals[i] *= -1;
      normals[i + 1] *= -1;
      normals[i + 2] *= -1;
    }
  // Every seam vertex uses the same world-space stencil, whether the
  // adjacent chunk is loaded or its corner heights are generated on demand.
  const stencil=(x:number,z:number)=>groundCorner(x,z,heights.has(cell(x,z))?0:authoredGroundHeight(x,z));
  for(let i=0;i<=32;i++)for(let j=0;j<=32;j++){
    if(i!==0&&j!==0&&i!==32&&j!==32)continue;
    const x=c.x0+i,z=c.z0+j,k=(i*33+j)*3;
    const n=groundNormal(stencil(x-1,z),stencil(x+1,z),stencil(x,z-1),stencil(x,z+1));
    normals[k]=n[0];normals[k+1]=n[1];normals[k+2]=n[2];
  }
  for(const entry of ridges){
    const pos=entry.vertex*3,x=positions[pos],y=positions[pos+1],z=positions[pos+2];
    const tone=cliffStone(seed,x,y,z,normals[pos+1],entry.patch,entry.kind==="snow");
    const i=entry.vertex*4;
    colors[i]=((tone>>16)&255)/255;
    colors[i+1]=((tone>>8)&255)/255;
    colors[i+2]=(tone&255)/255;
  }
  if(!tracksOnly)for (let i = 0; i < 32; i++)
    for (let j = 0; j < 32; j++) {
      const k = i * 33 + j,
        x = c.x0 + i,
        z = c.z0 + j;
      const t = c.groundSamples[i*32+j];
      if(insideInfill(x+.5,z+.5))continue;
      if(world.episode&&world.episode.step>=2&&episodeMap&&introCampGround(x+.5,z+.5)>.49){
        const detail=campGroundDetail(x+.5-episodeMap.center.x,z+.5-episodeMap.center.z);
        const q=sample(seed,x,z,9747);
        if(detail.grass>.27&&q<detail.grass*.66&&!excavated.has(cell(x,z))&&grassMark(collected,cell(x,z))!=="ash"&&rutAt(x+.5,z+.5)<.065){
          const a=.24+sample(seed,x,z,9748)*.52,b=.24+sample(seed,x,z,9749)*.52;
          const base=groundY(x+a,z+b),h=.14+detail.grass*.36;
          const hue=mixSurface(0x69784b,0x8c955b,q*.74);
          mats.push({rank:q,card:{x:x+a,y:base+.05,z:z+b,tile:plantTile.meadow,width:.64,height:.58,tint:hue,rotation:q*6.28,tilt:.076,drape:.05}});
          accents.push({rank:q+.12,card:{x:x+a,y:base+h*.44,z:z+b,tile:plantTile.grass,width:h*.8+.17,height:h,tint:hue,rotation:q*6.28,tilt:1.28}});
        }
        continue;
      }
      if(t.campPath)continue;
      if(decay&&t.surface&&t.surface!=="park"&&!excavated.has(cell(x,z))&&
        rutAt(x+.5,z+.5)<.065&&grassMark(collected,cell(x,z))!=="ash"&&
        !plots.some(p=>Math.max(Math.abs(x+.5-p.x),Math.abs(z+.5-p.z))<p.radius+1.15)){
        const reclaim=reclaimCity(seed,decay,t,x+.5,z+.5);
        if(reclaim>.13){
          const q=sample(seed,x,z,9355),a=.29+q*.45,b=.22+sample(seed,x,z,9356)*.56;
          const base=Math.max(t.street<=5.9?.029:-Infinity,groundY(x+a,z+b));
          const span=(.76+reclaim*.57)*(.80+q*.37), hue=blendTone(0x757854,0x84934e,q*.64+reclaim*.31);
          const roll=sample(seed,x,z,9357),angle=roll*Math.PI*2;
          mats.push({rank:roll*.72,card:{x:x+a,y:base+.05,z:z+b,tile:plantTile.meadow,
            width:span,height:span*.93,tint:blendTone(hue,0x566744,.23),rotation:angle,tilt:.076}});
          if(roll<reclaim*.93){
            const h=.24+sample(seed,x,z,9358)*.46+reclaim*.39;
            const card:Card={x:x+a,y:base+h*.44,z:z+b,tile:plantTile.grass,width:h*.74+.28,height:h,
              tint:hue,rotation:angle,tilt:1.28};
            accents.push({card,rank:roll*.69});
            if(!lowPower&&roll<reclaim*.34)
              accents.push({card:{...card,width:card.width*.86,rotation:angle+1.63},rank:roll*.69+.17});
          }
        }
        // Existing natural park/field code stays untouched.
        continue;
      }
      if (
        (colors[k * 4 + 1] >= colors[k * 4] &&
          colors[k * 4 + 2] > colors[k * 4 + 1]) ||
        (excavated.has(cell(x, z))||rutAt(x+.5,z+.5)>.063||grassMark(collected,cell(x,z))==="ash")
      )
        continue;
      if (
        t.edge < 0 || (t.surface && t.surface!=="park") ||
        t.road < 4 ||
        t.h > 6 ||
        plots.some(
          (p) => Math.max(Math.abs(x - p.x), Math.abs(z - p.z)) < p.radius + .9,
        )
      )
        continue;
      const field=arable(t)&&containsField(chunkField,x+.5,z+.5);
      const inRow=field&&furrow(field,x+.5,z+.5);
      const kind=habitat(t);
      if(kind==="snow"||kind==="rock") continue;
      const r0=sample(seed,x,z,581);
      const near=plots.reduce((m,p)=>Math.min(m,Math.max(Math.abs(x+.5-p.x),Math.abs(z+.5-p.z))-p.radius),99);
      const cover=vegetationCover(t,kind,near);
      const palette=vegetationPalette(t,kind,cover);
      if(!field&&kind==="forest"&&t.forest>.14&&near>2&&!t.surface){
        const patch=sample(seed,x/3,z/3,8242);
        if(sample(seed,x,z,8261)<.23){
          const a=.27+sample(seed,x,z,8262)*.46,b=.27+sample(seed,x,z,8263)*.46;
          const y=groundTriangle(positions[k*3+1],positions[(k+33)*3+1],positions[(k+1)*3+1],positions[(k+34)*3+1],a,b);
          const fern=patch>.36 && sample(seed,x,z,8266)>.38;
          const h=fern?.46+r0*.27:1.04+r0*.46;
          const turn=sample(seed,x,z,8264)*Math.PI*2;
          const card:Card={x:x+a,y:y+(fern?.31:.071),z:z+b,width:fern?.78+r0*.55:h,
            height:h,rotation:turn,tilt:fern?.51+r0*.39:.06,
            tint:fern?(t.wet?0x78914d:0x668349):patch>.53?0x8e794b:0x806344,
            tile:fern?plantTile.fern:plantTile.litter,drape:fern?undefined:.071};
          const rank=sample(seed,x,z,8265);
          understory.push({card,rank});
          if(!lowPower&&fern&&rank<.27)
            understory.push({rank:rank+.07,card:{...card,width:card.width*.86,rotation:turn+1.71,tilt:.46,y:card.y+.06}});
        }
      }
      if(!field&&cover>.09&&sample(seed,x,z,585)<Math.min(1,cover*1.35)){
        const a=.27+sample(seed,x,z,582)*.46, b=.27+sample(seed,x,z,583)*.46;
        const y=groundTriangle(positions[k*3+1],positions[(k+33)*3+1],positions[(k+1)*3+1],positions[(k+34)*3+1],a,b);
        const span=(1.34+r0*.52+(kind==="marsh"?.13:0))*(.55+cover*.56);
        const tint=tintSurface(palette.mat,.98+r0*.04);
        mats.push({rank:sample(seed,x,z,584),card:{
          x:x+a,y:y+.065,z:z+b,width:span,height:span*.94,tint,
          rotation:r0*Math.PI*2,tilt:.045+(r0-.5)*.055,
          tile:kind==="marsh"?plantTile.marsh:plantTile.meadow,drape:.065,
        }});
      }
      const amount=t.surface==="park" ? .72*cover : field?(inRow?(field.crop==="stubble"?.75:lowPower?1.35:2.20):0)
        : grassCount(t.patch,rng(),t.wet,lowPower,qualityProfiles.grass)*(kind==="marsh" ? (lowPower?.62:.52) : lowPower?.60:.49)*cover;
      const full=Math.floor(amount);
      const count=full+Number(rng()<amount-full);
      for(let n=0;n<count;n++){
        const a=rng(),b=rng(), r=rng();
        const h=field ? (.26+r*.37)*(field.crop==="stubble"?.52:1)
          : grassHeight(kind,r)*(.56+.48*cover);
        const y=groundTriangle(positions[k*3+1],positions[(k+33)*3+1],positions[(k+1)*3+1],positions[(k+34)*3+1],a,b);
        const tint=field ? (field.crop==="wheat"?0xd4ae63:field.crop==="green"?0x9dab62:0xb38852)
          : tintSurface(palette.upright,.96+r*.08);
        const angle=field ? (field.vertical?Math.PI/2:0)+r*.45 : r*Math.PI;
        const card:Card={
          x:x+a,y:y+h*.43,z:z+b,width:.53+r*.54,height:h*(field?1.11:1),
          tint,tile:(field&&field.crop!=="green")||(kind==="marsh"&&r>.66)?plantTile.wheat:plantTile.grass,
          rotation:angle,tilt:1.12+r*.30,
        };
        accents.push({card,rank:sample(seed,x,z,590+n*2)});
        if(!field&&kind!=="marsh"&&cover>.56&&sample(seed,x,z,599+n)>.93){
          accents.push({card:{...card,width:.32+r*.12,height:h*.76,y:y+h*.33,
            tint:r>.66?0xd9c899:0xc2a483,tile:plantTile.flower,tilt:.72+r*.32},rank:sample(seed,x,z,601+n)});
        }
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
  mesh.setVerticesData("dawnSurface",surface,false,4);
  mesh.setVerticesData("dawnWinter",winter,false,3);
  mesh.material = earth;
  mesh.receiveShadows = true;
  finishPendingChunk(c.key);
  if(tracksOnly){if(updateTrackPlants)refreshGrass(c);}
  else {
    supplyGrass(c,budgetGrass(mats,accents,lowPower,understory));
    rebuildPlants(c);
  }
}
