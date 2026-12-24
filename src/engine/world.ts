import {legacyBridgeStyle} from "./river";
import {buildLegacyBridgeVisual,type BridgeStyle} from "./legacyBridgeVisual";
import {parkLampAge,streetLens} from "./streetFixture";
import {dropUnownedCorners} from "./chunkEviction";
import {streetPockets,pocketOverlaps,type StreetPocket} from "./urbanStreetLife";
import {requestTerrain,takeTerrain,clearTerrainPrefetch,terrainAvailability} from "./terrainPrefetch";
import {gradeWidth} from "./groundProfile";
import {clearPendingTireTracks,finishPendingChunk} from "./pendingTireTracks";
import {approachingChunks,keepStreamChunk,nextBoundarySeconds,streamWorkDue} from "../config/chunkPrefetch";
import {medicalBed,equipmentParts as medicalEquipment} from "../config/campWardArt";
import {wallSegments} from "./doorGeometry";
import {registerDoor} from "./doorState";
import {drawDoorFrame} from "./doorView";
import { staticVehicleArt } from "../config/vehicleArt";
import { vehicleSurface } from "../config/pbrSurfaces";
import { infillWalls, isInfillBuilding, localInfill } from "./urbanInfill";
import { buildingDecay, reclaimCity, blendTone } from "./urbanDecay";
import { urbanSkin, drawUrbanGroundFace, type UrbanSkin } from "./urbanArchitecture";
import { campClearing } from "./region";
import { compoundFixtures, compoundFloor } from "./compoundPlan";
import { authoredRoom } from "./authoredRooms";
import { civicPaver } from "./urbanPlan";
import { episodeMap, introCampGround } from "./episodeLayout";
import { peaceful } from "../config/episode";
import { atBuilding, townDistrictAt, villageAround } from "./region";
import { grassMark } from "./grassMarks";
import { arable, containsField, equipmentFootprint, equipmentParts, fieldMachinery, fieldCell, fieldInCell,
  isEquipment, sample, seedKey, type Equipment } from "./scenery";
import { authoredGroundHeight, infillFoundationPlots, publicLotNeedsDrape } from "./groundSurface";
import {presentInfill} from "./infillPresence";
import { clearRoadCuts, dropRoadCuts } from "./roadCutGrid";
import { landscape, syncStoneMeshes } from "./landscape";
import { disposePlants, plantVisibility, rebuildPlants } from "./plantLayer";
import { expandAround, pruneRegion } from "./region";
import { route } from "../config/route";
import { sectorSize } from "../config/expedition";
import {
  cell,
  heights,
  terrain,
  roadDistance,
  elevation,
  excavated,
  sites,
  shore,
} from "./region";
import { surface } from "./water";
import { VoxelBatch, camera, lowPower } from "../engine/render";
import type { Chunk, Prop } from "../engine/types";
import { dist, seeded } from "../engine/math";
import { createCar } from "../systems/vehicles";
import { world } from "../engine/state";
import { powerAt } from "./region";
import { poleHeight, poleWidth } from "./infrastructurePlan";
import { drawCable, drawInfrastructure } from "./infrastructureView";
export const CHUNK = 32;
export const newCityObstacles=new WeakSet<Prop>();
export {presentInfill} from "./infillPresence";

export const chunks = new Map<string, Chunk>();
export const damage = new Map<string, number>();
export const destroyed = new Set<string>();
export const generatedCars = new Set<string>();
export const collected = new Set<string>();

export const wallColors = [0xb29a7c, 0x9c7770, 0x8d9996, 0xb7b1a3, 0x927f69];

export const carColors = [
  0xb83e3a, 0x316095, 0xd7a641, 0x47794a, 0xe1e1d9, 0x55545b,
];

export function createChunk(cx: number, cz: number, deferVisual=false) {
  const x0 = cx * 32,
    z0 = cz * 32,
    key = cx + "," + cz,
    random = seeded(cx, cz);
  expandAround({ x: x0 + 16, z: z0 + 16 });
  const sampled=takeTerrain(cx,cz);
  const chunk: Chunk = {
    key,
    x0,
    z0,
    objects: [],
    ground: [],
    groundSamples: [],
    corners: [],
    dirty: true,
    visualReady:false,
    tiles: [],
  };
  chunks.set(key, chunk);
  const nearby = sites.filter(
    (p) => Math.max(Math.abs(p.x-x0-16),Math.abs(p.z-z0-16)) < Math.max(52,p.compound?p.radius+22:0),
  );
  const ground = (...g: number[]) => chunk.ground.push(g);
  const sceneSeed = seedKey(world.seed);
  const power = powerAt(cx,cz);
  const village = villageAround({x:x0+16,z:z0+16});
  const district = townDistrictAt(x0+16,z0+16);
  const chunkField=fieldInCell(sceneSeed,Math.floor(x0/fieldCell),Math.floor(z0/fieldCell));
  function add(
    type: string,
    x: number,
    z: number,
    w: number,
    d: number,
    hp: number,
    color: number,
    height: number,
    floor?: number,
    facade?:UrbanSkin,
  ) {
    if (Math.floor(x / 32) !== cx || Math.floor(z / 32) !== cz) return;
    const id =
      type + ":" + x + ":" + z + (floor && floor > 1 ? ":" + floor : "");
    if (destroyed.has(id)) {
      if (["wall", "door", "window", "compoundWall"].includes(type))
        for (let i = -1; i <= 1; i++)
          ground(
            x + i * 0.38,
            0.12,
            z + i * 0.13,
            0.43,
            0.24 + (i + 1) * 0.07,
            0.42,
            0x776b5b,
          );
      return;
    }
    const prop:Prop={
      id,type,x,z,w,d,hp:damage.get(id)??hp,maxHp:hp,floor,facade,color,height,chunk,
    };
    chunk.objects.push(prop);
    return prop;
  }
  // Populate the actual ground vertices before colliders, decor and meshes.
  // Allow enough context for the widest high-elevation building-pad feather.
  let tallest=0;
  for(let i=0;i<=32;i++)for(let j=0;j<=32;j++){
    const t=sampled?.corners[i*33+j]??terrain(x0+i,z0+j);chunk.corners[i*33+j]=t;tallest=Math.max(tallest,t.h);
  }
  // The actual maximum grading distance in the chunk replaces the previous
  // 640m site scan at every vertex. Explicitly retain possible runways.
  const grade=gradeWidth(tallest),reach=grade+4+16;
  const padPlots=sites.filter(p=>Math.max(Math.abs(p.x-x0-16),Math.abs(p.z-z0-16))<=reach+p.radius||
    p.kind===0&&Math.abs(p.x+14-x0-16)<=20+grade&&Math.abs(p.z-z0-16)<=51+grade);
  const infillReach=gradeWidth(tallest)+4;
  const infillPads=infillFoundationPlots(x0-infillReach,x0+32+infillReach,z0-infillReach,z0+32+infillReach);
  for(let i=0;i<=32;i++)for(let j=0;j<=32;j++){
    const x=x0+i,z=z0+j;
    heights.set(cell(x,z),authoredGroundHeight(x,z,chunk.corners[i*33+j],padPlots,infillPads));
  }
  for (let i = 0; i < 32; i++)
    for (let j = 0; j < 32; j++) {
      const x = x0 + i + 0.5,
        z = z0 + j + 0.5;
      const t = sampled?.centers[i*32+j]??terrain(x, z);
      chunk.groundSamples[i*32+j]=t;
      const camp = world.episode && world.episode.step>=2 ? introCampGround(x,z) : 0;
      const plot = nearby.find(
        (p) => Math.max(Math.abs(p.x - x), Math.abs(p.z - z)) < p.radius + 4,
      );
      const runwaySite = nearby.find(
        (p) =>
          p.kind === 0 && Math.abs(x - p.x - 14) < 4 && Math.abs(z - p.z) < 35 && t.edge > 0.6,
      );
      const runway=!!runwaySite;
      const pad =
        plot &&
        Math.abs(plot.x - x) <= plot.radius &&
        Math.abs(plot.z - z) <= plot.radius;
      const start =
        Math.abs(x - route[0].x) < 5 && Math.abs(z - route[0].z - 6) < 12;
      const road = !pad && (start || t.road <= 3.6);
      const river = t.edge < 0;
      const h=elevation(x,z);
      const base = river && !road ? -0.65 : h;
      const tint = Math.floor(random() * 10) * 0x010101;
      const street = t.surface==="asphalt"||t.surface==="crossing";
      const sidewalk=t.surface==="sidewalk"||t.surface==="parkPath";
      const civic=t.surface==="courtyard"||t.surface==="plaza"||t.surface==="promenade"?t.surface:undefined;
      const urbanYard=!!plot?.urban&&t.edge>=0&&!street;
      const color = plot?.compound&&pad&&!river?compoundFloor(plot,plot.compound,x,z):camp>.75&&!road&&!river ? 0x72654d : river
        ? road
          ? 0x906744
          : 0x295469
        : runway ? 0x42464d
          : t.surface==="crossing" ? 0xa2a39b
          : street ? 0x3e4449
          : sidewalk ? (t.surface==="parkPath"?0x9f957f:0x858986)
          : t.surface==="park" ? 0x58683f
          : civic?civicPaver(x,z,civic)
          : urbanYard ? 0x99978c
          : pad
          ? 0x986c45
          : road || runway
            ? 0x46464a
            : t.edge < 2
              ? 0xb7a06d
              : h > 11
                ? 0xd4e1e9
                : h > 5
                  ? 0x706c64
                  : t.wet
                    ? 0x485933
                    : t.forest > 0.14
                      ? 0x536335
                      : 0x89793f;
      ground(x, base - 1.6, z, 1, 3.2, 1, color + tint);
      if (t.edge < 3) chunk.tiles.push(x - 0.5, z - 0.5);
      if (river) {
        if (district && t.surface) continue; // city decking is in the continuous terrain mesh
        if (road) {
          const bridgeFrom=chunk.ground.length;
          const style = legacyBridgeStyle(x,z);
          const deck = [0x936a49, 0x646e73, 0x89857a][style] + tint;
          (chunk.legacyBridge??=[]).push({x,z,style:style as BridgeStyle,color:deck});
          if (t.road > 2.8 && style === 1) {
            ground(x, 1.18, z, 0.93, 0.12, 0.93, 0x883729);
            if ((i + j) % 4 === 0)
              ground(x, 1.43, z, 0.24, 2.85, 0.24, 0xbd5033);
          }
          if (t.road > 2.8 && style === 2)
            ground(x, 0.56, z, 0.94, 0.29, 0.94, 0xaaa79c);
          ground(
            x,
            0.04,
            z,
            style === 0 ? 0.97 : 1,
            0.08,
            style === 0 ? 0.91 : 1,
            deck,
          );
          if (t.road > 2.8) {
            ground(
              x,
              0.24,
              z,
              0.94,
              0.36,
              0.94,
              style === 1 ? 0x973e28 : 0xd9ba84,
            );
            if ((i + j) % 3 === 0)
              ground(x, 0.65, z, 0.25, 1.1, 0.25, 0x474852);
          } else if (t.road < 0.55 && style !== 0)
            ground(x, 0.09, z, 0.5, 0.03, 0.5, 0xeacc8b);
          // Keep the legacy records for the compatibility canvas/minimap;
          // the native WebGL batch uses their actual occupied cell union.
          for(let n=bridgeFrom;n<chunk.ground.length;n++)chunk.ground[n][7]=style+1;
        }
        continue;
      }
      if (street || sidewalk || civic) {
        if (t.surface==="asphalt" && (road || runway)) random(); // keep prop seeds stable
        continue;
      }
      if (road || runway) {
        // Preserve the runway marks and the legacy damage locations, but
        // do not render either as raised voxels detached from the pavement.
        if(runway&&Math.abs(x-(runwaySite?.x??0)-14)<.5&&
          ((Math.floor(z-(runwaySite?.z??0))%5)+5)%5<3)
          (chunk.roadDecals??=[]).push({x,z,width:.55,length:.55,angle:0,color:0xdac483,paint:true});
        // Preserve the same cosmetic wear locations and RNG stream; vary
        // only the tiny flat footprint so every mark is no longer an
        // identical horizontal black rectangle across the road.
        if(random()<.18){
          const q=sample(sceneSeed,x,z,13211),r=sample(sceneSeed,x,z,13212);
          (chunk.roadDecals??=[]).push({x,z,width:.27+q*.10,length:.085+r*.035,angle:sample(sceneSeed,x,z,13213)*Math.PI,color:0x303039,paint:false});
        }
        if(runwaySite?.infrastructure==="airfield"&&sample(sceneSeed,x,z,13210)>.87)
          ground(x,h+.027,z,.13,.048,.77,0x4c5540);
        continue;
      }
      if (camp>.48 || t.campPath || plot || t.surface==="park" || Math.hypot(x - 4, z - 4) < 8) continue;
      const field = arable(t) && containsField(chunkField,x,z);
      if (field) continue;
      // Preserve procedural prop/RNG sequence for old saves, but no
      // solid grass stalks: the shared blade/reed shader draws these now.
      if ((t.edge < 2 || t.wet) && random() < 0.42) random();
      const chance = random();
      const barren=t.massif && h>=t.snowline*.43;
      if (chance < (t.forest > 0.12 ? 0.038 : 0.003) && !barren && t.road > 5) {
        const pine = random() > 0.36;
        add(pine ? "pine" : "tree", x, z, 0.66, 0.66, 60, 0xb85d24, 4);
      } else if (chance > 0.997 && !barren) add("rock", x, z, 1, 1, 110, 0x79716c, 0.68);
      else if (random() < 0.45 && h < 7) {
        random();random();
        if(random()<.16)random();
      }
    }
  if(district&&!campClearing(x0+16,z0+16)) {
    const {signature,identity}=district;
    const ruin=!peaceful(world.episode);
    if(signature)add(identity.landmark,signature.x,signature.z,2.1,2.0,230,identity.accent,5.6);
    if(ruin){
      if(signature){
        const x=signature.x+(identity.salt%2===0?-3.8:3.8),z=signature.z-3.1;
        const t=terrain(x,z);
        if(t.edge>4&&t.road>6.8&&!atBuilding({x,z},3.4)&&
          !route.some(p=>Math.hypot(p.x-x,p.z-z)<9.0)){
          const [w,d]=equipmentFootprint("wreck");
          add("wreck",x,z,w,d,180,0x766550,1.8);
        }
      }
      // Low rubble and sunken debris are decorative. Keep the two driving
      // lanes, entry thresholds, and all expedition collision unchanged.
      for(let ix=1;ix<31;ix+=3)for(let iz=1;iz<31;iz+=3){
        const x=x0+ix+.52,z=z0+iz+.46,t=chunk.groundSamples[ix*32+iz];
        if(!t||t.campPath||t.road<4.2||reclaimCity(sceneSeed,identity,t,x,z)<.40||
          sample(sceneSeed,x,z,9369)<.52||atBuilding({x,z},1.6))continue;
        const r=sample(sceneSeed,x,z,9370),m=sample(sceneSeed,x,z,9371);
        ground(x,.11+r*.12,z,.23+r*.68,.18+r*.21,.20+m*.69,m>.53?0x70695e:0x5d5b50);
        ground(x+.31,.081,z-.38,.16+r*.35,.14,.21+m*.27,0x897a63);
        if(m>.79)ground(x-.38,.07,z+.19,.51,.10,.39,0x705048);
      }
    }
    if(district.authored)for(const p of district.authored.props)add(p.type,p.x,p.z,p.w,p.d,180,p.color,p.height);
    for(const park of district.parks) {
      if(district.authored?.x===park.x&&district.authored.z===park.z)continue;
      if(Math.abs(x0+16-park.x)>35||Math.abs(z0+16-park.z)>35)continue;
      for(const side of [-1,1]){
        for(const row of [-1,1]){
          add("bench",park.x+side*3.1,park.z+row*6,1.52,.62,60,0x745a42,.58);
          add("parkLamp",park.x+side*2.7,park.z+row*10.4,.15,.15,90,0x46484a,3.8);
          add("tree",park.x+side*8.6,park.z+row*7.9,.75,.75,85,0xb85d24,4.7);
          add("tree",park.x+side*12.7,park.z+row*12.9,.7,.7,85,0xb85d24,4.1);
          add("urbanPlanter",park.x+side*5.2,park.z+row*12,2.2,1.3,70,0x858072,.6);
        }
      }
      add("streetSign",park.x+2.6,park.z+park.radius-2,.35,.3,80,0x59644b,2.0);
      if (park.radius >= 9) add("playgroundSwing",park.x,park.z+2.7,.12,.12,120,0x4d7864,2.65);
    }
    // Each square has one furnished center, with walking access left
    // open along both axes. Coordinates are deterministic and chunk-owned.
    const bx0=Math.floor((x0-12-district.hub.x)/district.step),
      bx1=Math.floor((x0+44-district.hub.x)/district.step);
    const bz0=Math.floor((z0-12-district.hub.z)/district.step),
      bz1=Math.floor((z0+44-district.hub.z)/district.step);
    function paving(x:number,z:number,w:number,d:number,color:number,h=.023,drape=false,turf=false){
      const a=Math.max(x0,x-w/2),b=Math.min(x0+32,x+w/2),c=Math.max(z0,z-d/2),e=Math.min(z0+32,z+d/2);
      if(b<=a||e<=c)return;
      const tint=ruin?blendTone(color,0x645f52,.51):color;
      if(drape)(chunk.cityPaving??=[]).push({x:(a+b)/2,z:(c+e)/2,w:b-a,d:e-c,height:h+.0085,color:tint,turf});
      else ground((a+b)/2,h,(c+e)/2,b-a,.017,e-c,tint);
    }
    function addNewCityProp(...args:Parameters<typeof add>){
      const o=add(...args);
      if(o)newCityObstacles.add(o);
      return o;
    }
    const infill=Math.max(Math.abs(x0+16-district.hub.x),Math.abs(z0+16-district.hub.z))<=district.extent+29
      ?district.infill:undefined;
    if(infill)for(const plot of localInfill(infill,x0,z0)){
      if(!presentInfill(plot))continue;
      const {x,z,w,d,front,roll,kind}=plot;
      if(isInfillBuilding(kind)){
        const facade=kind==="garage"?undefined:urbanSkin(sceneSeed,x,z,kind==="shop"?16:14,kind==="shop",district.identity);
        paving(x,z,w,d,kind==="shop"?0xa89b81:kind==="civic"?0x9e9a86:0x858476,.030);
        for(const wall of infillWalls(plot)){
          const prop=addNewCityProp(wall.type,wall.x,wall.z,wall.w,wall.d,
            wall.type==="wall"?140:90,plot.color,wall.height,undefined,facade);
          if(prop&&wall.type==="door")registerDoor(prop,front,kind==="garage"||kind==="workshop"?"steel":kind==="shop"||kind==="civic"?"glass":"wood");
        }
        if(kind==="shop"||kind==="civic"){
          addNewCityProp("officeDesk",x-w*.29,z-front*d*.25,1.72,.92,95,0x897d60,1.45);
          addNewCityProp("supplyShelf",x+w*.31,z-front*d*.23,2.4,1.25,85,0x777055,1.9);
          addNewCityProp("stopMarker",x-w*.34,z+front*(d*.5+1),.18,.18,95,0x576a63,2.65);
        }else if(kind==="garage"||kind==="workshop"){
          addNewCityProp("repairBench",x+w*.26,z-front*d*.27,2.4,1.1,70,0x7f725c,1.1);
          if(roll>.56)addNewCityProp("crate",x-w*.27,z-front*d*.23,1.3,1.3,45,0x78643e,1);
        }else {
          addNewCityProp("table",x+w*.24,z-front*d*.20,1.6,.9,58,0x867758,1.04);
          if(roll>.32)addNewCityProp("cabinet",x-w*.29,z-front*(d*.48-.5),1.3,.56,55,0x8c785f,1.63);
        }
      } else if(kind==="court"){
        const drape=publicLotNeedsDrape(plot);
        paving(x,z,w,d,0x8e8d78,.031,drape);
        paving(x,z,w-.46,d-.42,0x697b4f,.046,drape,true);
        paving(x,z,.96,d,0xb0a790,.058,drape);
        for(const side of [-1,1]){
          const tx=x+side*w*.32,tz=z+front*d*.19;
          addNewCityProp("tree",tx,tz,.55,.55,75,0xa27348,4.24+roll*.81);
          paving(tx,tz,1.93,2.14,0x5d6345,.065,drape,true);
          addNewCityProp("bench",x+side*w*.23,z-front*d*.22,1.48,.57,55,0x765d46,.57);
        }
        if(roll>.54)addNewCityProp("parkLamp",x+w*.36,z-front*d*.34,.16,.16,70,0x505751,3.8);
      }else if(kind==="parking"){
        paving(x,z,w,d,0x5c605d,.031);
        for(const a of [-1.5,-.5,.5,1.5])paving(x+a*w*.257,z,.10,d*.73,ruin?0x8c8572:0xb6ac87,.053);
        paving(x,z-front*d*.39,w*.79,.10,0xaaa488,.052);
        // Static vehicles in bays are scenery with ordinary collision. They
        // do not flood the save or become *traffic* agents while streaming.
        const side=roll>.50?1:-1;
        if(!ruin||roll>.18)
          addNewCityProp(ruin?"wreck":"infillParked",x+side*w*.26,z,1.88,4.2,110,
            ruin?0x745a47:carColors[Math.floor(roll*carColors.length)],1.74);
      }else if(kind==="service"){
        paving(x,z,w,d,0x818076,.031,publicLotNeedsDrape(plot));
        addNewCityProp("urbanPlanter",x+w*.18,z+front*.65,1.62,1.03,70,0x858072,.57);
        addNewCityProp("urbanBin",x-w*.26,z-front*.57,.54,.50,60,0x57625a,.81);
        if(ruin)addNewCityProp("bundle",x+.5,z-front*1.04,.89,.65,40,0x756048,.58);
      }
    }
    for(const stop of district.stops??[]){
      const {x,z,side,vertical}=stop;
      if(Math.abs(x0+16-x)>23||Math.abs(z0+16-z)>23)continue;
      paving(x,z,vertical?2.16:6.42,vertical?6.42:2.16,0x95948c);
      add("streetStop"+(vertical?"V":"H")+(side>0?"P":"N"),
        x,z,vertical?1.64:5.74,vertical?5.74:1.64,125,0x46656b,2.77);
      const kx=x+(vertical?0:3.85),kz=z+(vertical?3.85:0);
      add("stopMarker",kx,kz,.18,.18,95,0x4a727d,2.65);
      add("urbanBin",x+(vertical?0:-3.67),z+(vertical?-3.67:0),.46,.44,65,0x4c6261,.81);
    }
    for(let bx=bx0;bx<=bx1;bx++)for(let bz=bz0;bz<=bz1;bz++){
      const yard=district.yards?.[bx+","+bz];
      if(yard){
        const {x,z,wid,dep,use}=yard;
        if(use==="sport"){
          paving(x,z,wid*2,dep*2,0x637b70);
          for(const j of [-1,1]){
            paving(x+j*(wid-.49),z,.12,dep*2-.7,0xcdc0a3,.037);
            paving(x,z+j*(dep-.37),wid*2-.85,.12,0xcdc0a3,.037);
            paving(x+j*(wid-2.2),z,.095,3.8,0xc0b29f,.037);
            add(j===1?"sportHoopP":"sportHoopN",x+j*(wid-1.08),z,.28,.31,115,0x49555a,3.35);
          }
          paving(x,z,.11,dep*2-.74,0xcabda6,.037);
          for(const a of [-1,1]){
            paving(x+a*.89,z,.092,1.58,0xc5b99f,.038);
            paving(x,z+a*.78,1.8,.093,0xc5b99f,.038);
          }
        }else if(use==="play"){
          // Rubber surfaces are intentionally restrained, with the pavement
          // broken into a path, play zones and raised planting islands.
          paving(x,z,wid*2,dep*2,0x99917d);
          paving(x,z,wid*2-.48,dep*2-.48,0x847b67,.032);
          paving(x-2.8,z+.4,4.1,5.75,0x9b8168,.043);
          paving(x+2.35,z-.55,3.9,5.35,0x758575,.043);
          paving(x,z,1.15,dep*2-.25,0xb2a58a,.055);
          add("playTower",x-3.1,z+.2,2.54,2.46,105,0xad8752,3.15);
          add("playSwing",x+2.7,z-.26,2.8,1.25,95,0x657d84,2.37);
          // Keep the central entrance and access strip clear. Add benches,
          // planted corners and a small sandpit at the side of play equipment.
          for(const side of [-1,1]){
            const px=x+side*(wid-.87);
            paving(px,z+dep-1.10,1.57,1.63,0x65734d,.061);
            addNewCityProp("tree",px,z+dep-1.10,.44,.44,65,0xa27348,3.6);
            addNewCityProp("bench",x+side*(wid-2.15),z-dep+.66,1.52,.60,65,0x776451,.57);
            addNewCityProp("urbanPlanter",px,z-dep+.82,1.37,.99,65,0x8b8576,.49);
          }
          addNewCityProp("urbanSandpit",x+2.9,z+dep-1.07,2.25,1.48,65,0xb7a276,.30);
          addNewCityProp("parkLamp",x-wid+.5,z+dep-.32,.15,.15,85,0x515750,3.6);
        }else{
          for(const a of [-1,1]){
            add("tree",x+a*4.55,z+1.85,.56,.58,80,0xa27348,4.55);
            add("bench",x+a*3.1,z-.23,1.5,.58,65,0x745a42,.58);
            add("urbanPlanter",x+a*4.56,z-2.49,2.42,1.30,70,0x8b8576,.65);
          }
        }
        add("urbanBin",x+wid-1.01,z-dep+.47,.46,.44,65,0x5d6e63,.81);
      }
      const plaza=district.blocks[bx+","+bz];
      if(plaza?.use!=="plaza")continue;
      for(const side of [-1,1]){
        const x=plaza.x+side*7,z=plaza.z;
        if(shore(x,z)>2&&!atBuilding({x,z},2)){
          add("bench",x,z,1.52,.62,60,0x64503b,.58);
          add("parkLamp",x,z+2,.16,.16,80,0x4c5150,3.8);
          add("urbanPlanter",x,z-2.6,2.4,1.5,65,0x85817c,.58);
        }
      }
      // Landmark offset from both desire lines; the square stays traversable
      // and the clock is visible from its street-facing entry.
      const clock={x:plaza.x+3.8,z:plaza.z+4.4};
      if(shore(clock.x,clock.z)>3&&!atBuilding(clock,2.1))
        add("urbanClock",clock.x,clock.z,1.05,1.03,95,0x3c5450,4.35);
      const x=plaza.x+3.5,z=plaza.z-5.7;
      if(shore(x,z)>2&&!atBuilding({x,z},1.7))
        add("streetSign",x,z,1.3,.24,75,0x3e6c6d,2.5);
    }
    // At most five small mixed-use pockets per streamed chunk. These
    // are constrained by real existing frontages, cleared paths, and
    // surrounding colliders, including story locations across chunk edges.
    const streetClear=(p:StreetPocket)=>{
      for(const dx of [-p.w*.5,0,p.w*.5])for(const dz of [-p.d*.5,0,p.d*.5]){
        const x=p.x+dx,z=p.z+dz,t=terrain(x,z);
        if(t.campPath||t.edge<2.1||t.street<6.12||t.road<5.4||
          !t.surface||["park","parkPath","asphalt","crossing","promenade","sidewalk"].includes(t.surface)||atBuilding({x,z},1.6))return false;
      }
      for(const q of nearby){
        if(pocketOverlaps(p,{...q,w:2*q.radius,d:2*q.radius},2.4))return false;
        // The fixed entrance and access lane extend south of a lot.
        if(pocketOverlaps(p,{x:q.x,z:q.z+q.radius+4,w:3.4,d:8},1.4))return false;
        if(q.access?.length&&q.access.length>1){const a=q.access[0],b=q.access[1];
          if(pocketOverlaps(p,{x:(a.x+b.x)/2,z:(a.z+b.z)/2,w:Math.abs(a.x-b.x)+3.6,d:Math.abs(a.z-b.z)+3.6},.8))return false;
        }
      }
      for(const q of district.infill??[])
        if(pocketOverlaps(p,q,2.0)||
          isInfillBuilding(q.kind)&&pocketOverlaps(p,{x:q.x,z:q.z+q.front*(q.d*.5+2.2),w:2.6,d:4.7},.9))return false;
      for(const q of Object.values(district.yards??{}))if(pocketOverlaps(p,{...q,w:q.wid*2,d:q.dep*2},1.6))return false;
      for(const q of district.stops??[])if(pocketOverlaps(p,{...q,w:q.vertical?3.5:9,d:q.vertical?9:3.5},1.9))return false;
      if(district.signature&&pocketOverlaps(p,{...district.signature,w:4,d:4},2))return false;
      if(route.some(q=>dist(q,p)<8)||episodeMap?.goals.some(q=>dist(q,p)<8)||
          episodeMap?.office.stops.some(q=>dist(q,p)<7)||episodeMap&&dist(episodeMap.drive.park,p)<11)return false;
      return !chunk.objects.some(q=>pocketOverlaps(p,q,1.6));
    };
    for(const p of streetPockets(sceneSeed,district,{x0,z0},streetClear)){
      const {x,z,w,d,kind,vertical,roll}=p;
      const at=(u:number,v:number)=>({x:x+(vertical?v:u),z:z+(vertical?u:v)});
      if(kind==="garden"){
        paving(x,z,w,d,0xb1a692,.041);
        paving(x,z,w-.40,d-.40,0x6a7c50,.061);
        const t=at(-.95,0.12),b=at(1.05,.10),c=at(2.15,0);
        addNewCityProp("tree",t.x,t.z,.52,.52,75,0xa27348,4.1);
        addNewCityProp("bench",b.x,b.z,vertical?.60:1.55,vertical?1.55:.60,65,0x78624e,.57);
        addNewCityProp("urbanBin",c.x,c.z,.44,.44,65,0x59665b,.81);
        // A low border visually anchors the pocket without making the
        // courtyard an obstacle course. Slightly varied perennial clusters.
        // Graphics quality changes only small, noncolliding paving accents,
        // never the physical trees, benches, bins or parking obstacles.
        if(!lowPower)for(const u of [-2.1,.15,2.1]){
          const q=at(u,vertical?-.8:-1.05);
          paving(q.x,q.z,vertical?.63:1.02,vertical?1.02:.63,ruin?0x77734d:0x84965f,.077);
        }
      }else if(kind==="parking"){
        paving(x,z,w,d,0x74746b,.043);
        paving(x,z,w-.18,d-.18,0x505751,.055);
        const span=vertical?d:w;
        for(const u of [-span*.41,0,span*.41]){
          const q=at(u,0);
          paving(q.x,q.z,vertical?2.45:.086,vertical?.086:2.45,0xbebb9b,.073);
        }
        // Perpendicular bay: identical ordinary collider and compact artwork.
        if(!vertical){
          const q=at(roll>.55?1.5:-1.5,0);
          addNewCityProp(ruin?"wreck":"infillParked",q.x,q.z,1.85,3.9,110,
            ruin?0x79614b:carColors[Math.floor(roll*carColors.length)],1.74);
        }else{
          const q=at(0,0);
          addNewCityProp("urbanBikeRack",q.x,q.z,1.70,2.6,70,0x576568,.8);
        }
      }else if(kind==="market"){
        paving(x,z,w,d,0xae9e83,.043);
        if(vertical){
          addNewCityProp("urbanKiosk",x,z,w-.6,d-.7,100,ruin?0x786e5b:district.identity.accent,2.5);
        }else{
          addNewCityProp("marketBooth",x,z-.32,w-.65,d-.96,110,ruin?0x786e5b:district.identity.accent,2.75);
        }
      }else{
        paving(x,z,w,d,0x8e8c7b,.043);
        addNewCityProp("urbanBikeRack",x,z,vertical?1.18:2.55,vertical?2.55:1.18,65,0x59615a,.72);
      }
    }
    // One post per real intersection. Position it on the sidewalk, not in
    // either carriageway or pedestrian path.
    const corners=new Set<string>();
    for(const street of district.streets)for(const p of [street.a,street.b]){
      const x=p.x+5.25,z=p.z+5.25,k=cell(p.x,p.z);
      if(corners.has(k)||Math.floor(x/32)!==cx||Math.floor(z/32)!==cz)continue;
      corners.add(k);
      if(shore(x,z)<1.9||atBuilding({x,z},.9)||terrain(x,z).street<3.9)continue;
      add("parkLamp",x,z,.17,.17,100,0x494d4d,4.4);
      if((street.main||sample(sceneSeed,x,z,6741)<.38))
        add("trafficLight",x-1.42,z+1,.18,.18,105,0x4a4b43,3.5);
    }
  }
  function machine(kind: Equipment, x:number, z:number, color:number) {
    if(peaceful(world.episode)&&!["tractor","combine"].includes(kind))return;
    if((kind==="tractor"||kind==="combine")&&!arable(terrain(x,z)))return;
    if(world.episode&&world.episode.step>=2&&introCampGround(x,z)>.2)return;
    const [w,d]=equipmentFootprint(kind);
    // Keep the entire footprint out of water and away from doors/road centerlines.
    if ([[-w/2,-d/2],[-w/2,d/2],[w/2,-d/2],[w/2,d/2],[0,0]].some(([dx,dz]) =>
      shore(x+dx,z+dz) < 1.2 || atBuilding({x:x+dx,z:z+dz}, .65))) return;
    if (Math.hypot(x-route[0].x,z-route[0].z)<28 || terrain(x,z).h>3.5) return;
    add(kind,x,z,w,d,kind==="tracked-wreck"?310:180,color,1.8);
  }
  for(let a=Math.floor(x0/fieldCell);a<=Math.floor((x0+31)/fieldCell);a++)
    for(let b=Math.floor(z0/fieldCell);b<=Math.floor((z0+31)/fieldCell);b++) {
      const field=fieldInCell(sceneSeed,a,b);
      if(!field) continue;
      for(const {kind,x,z} of fieldMachinery(field,terrain,(x,z)=>
        !atBuilding({x,z},5)&&Math.hypot(x-route[0].x,z-route[0].z)>=28&&
        !(world.episode&&world.episode.step>=2&&introCampGround(x,z)>.2)))
        machine(kind,x,z,kind==="tractor"?0xa8523b:0x9a7848);
    }
  if(village) {
    const {x,z}=village.camp;
    for(const a of [-1,1]) {
      add("bench",x+a*3.4,z+1,1.5,.57,50,0x806044,.55);
      add("bundle",x+a*3.6,z-1.6,.89,.65,40,0x756048,.58);
    }
    add("canopy",x,z-4.9,3.8,1.48,80,0x7d8170,2.4);
  }
  if(world.episode&&world.episode.step>=2&&episodeMap) {
    for(const p of episodeMap.props) {
      if(p.type==="storyTentTop")continue;
      if(p.type==="storyHatch"&&world.episode.step>=4)continue;
      add(p.type,p.x,p.z,p.w,p.d,
        p.type==="storyRubble"?45:p.type==="storyWreck"?240:9000,p.color,p.h);
    }
  }
  for(const p of power.poles)add("infraPole",p.x,p.z,poleWidth,poleWidth,9000,0x65645f,poleHeight);
  if(!peaceful(world.episode))add("bus", route[0].x - 2.42, route[0].z + 1, 2.4, 7.8, 420, 0x974930, 2.6);
  for (const site of nearby) {
    const { x, z, kind, radius: r } = site;
    if(site.compound){
      for(const fixture of compoundFixtures(site as typeof site & {compound:NonNullable<typeof site.compound>},cx,cz))
        add(fixture.type,fixture.x,fixture.z,fixture.w,fixture.d,fixture.type==="compoundWall"?280:105,fixture.color,fixture.h,1);
      if(!peaceful(world.episode)&&Math.floor(x/32)===cx&&Math.floor(z/32)===cz){
        const id="site:"+x+","+z;
        if(!collected.has(id)&&!world.drops.some(d=>d.id===id))
          world.drops.push({id,x,z,type:site.compound==="shelter"?"med":"parts",life:Infinity});
      }
      continue;
    }
    const siteDistrict=townDistrictAt(x,z);
    const skin=site.urban||kind>=14&&kind<=16&&siteDistrict
      ?urbanSkin(sceneSeed,x,z,kind,site.landmark==="office",siteDistrict?.identity):undefined;
    const color = skin?.wall??(site.infrastructure==="house" ? 0x907861 :
      wallColors[(kind + Math.abs(Math.floor(z))) % wallColors.length]);
    if ([4, 8, 11, 12].includes(kind)) {
      const col=[0x704739,0x69716c,0x635454][Math.floor(sample(sceneSeed,x,z,72)*3)];
      machine("wreck",x+r+4,z-r*.45,col);
    }
    if (site.landmark==="office") {
      add("streetSign",x-r*.61,z+r+.86,.31,.25,85,0x537485,1.95);
      add("urbanPlanter",x+r*.62,z+r+1.15,1.95,1.12,95,0x828580,.57);
      add("officeDesk",x-2.65,z+r-2.8,1.72,.92,95,0x8c8273,1.45);
    }
    if (site.landmark==="base") {
      for(const side of [-1,1]){
        add("streetSign",x+side*(r-1.6),z+r+1.9,.33,.32,95,0x706949,2.4);
        add("baseShed",x+side*(r+4.4),z-r*.33,3.7,5.25,220,0x666a55,2.58);
      }
    }
    if (site.landmark==="airfield"||site.infrastructure==="airfield") {
      for(const side of [-1,1]) for(const o of [-31,-22,-12,12,22,31])
        if(shore(x+14+side*4.2,z+o)>1.1)
          add("runwayLamp",x+14+side*4.2,z+o,.18,.18,45,0x9dbcd0,.56);
    }
    if(site.infrastructure){
      add("infraBoard",x-r,z+r+1.7,1.36,.14,110,0x665647,1.58);
      if(site.infrastructure==="radio"||site.infrastructure==="cell")
        add(site.infrastructure==="radio"?"infraRadio":"infraCell",x+r+2.25,z-2.5,1.45,1.45,9000,0x8c8981,site.infrastructure==="radio"?17.35:14);
      if(site.infrastructure==="water")
        add("infraWater",x+r+2.4,z-1.6,1.85,1.7,9000,0x72817e,4.65);
      if(site.infrastructure==="depot")
        add("baseShed",x-r-3.1,z-1,4.6,5.25,220,0x766e58,2.58);
      if(site.infrastructure==="airfield")
        add("infraWindsock",x+22,z+20,.43,.43,140,0x8c8981,4.4);
      if(site.infrastructure==="house"){
        add("bed",x+r-2,z+2,2,3,50,0x705543,1);
        add("hearth",x-r+1.18,z+r-1.11,1.24,1.09,85,0x676056,1.6);
      }
    }
    if ([3,9].includes(kind)) {
      machine("military-truck",x+r+5,z+2,0x666a47);
      machine("tracked-wreck",x-r-5,z+4,0x535e43);
    }
    const style=kind===3||kind===4||kind===5||kind===8||kind===9?"steel":skin?"glass":"wood";
    for(const side of [-1,1]){
      for(const row of wallSegments(r,false,true)){
        const prop=add(row.type,x+row.along,z+r*side,row.span,.4,row.type==="door"?65:100,color,2.6,undefined,skin);
        if(prop&&row.type==="door")registerDoor(prop,side,style);
      }
      for(const row of wallSegments(r,true,side===1)){
        const prop=add(row.type,x+r*side,z+row.along,.4,row.span,100,color,2.6,undefined,skin);
        if(prop&&row.type==="door")registerDoor(prop,side,style);
      }
    }
    for (let floor = 1; floor <= site.floors; floor++) {
      const side = floor % 2 ? 1 : -1;
      add("crate", x - 2 * side, z - 3, 1.3, 1.3, 45, 0x785329, 1, floor);
      add(
        "crate",
        x + 2,
        z + (floor % 3 ? 3 : 1),
        1.3,
        1.3,
        45,
        0x785329,
        1,
        floor,
      );
      add(
        "desk",
        x + 2 * side,
        z - 3,
        2,
        1,
        50,
        kind === 2 ? 0xe1eae4 : 0x75513b,
        1,
        floor,
      );
      if(site.village) {
        add("hearth",x+r-1.12,z+r-1.17,1.24,1.09,85,0x69625b,1.6,floor);
        add("table",x-r+1.23,z+r-1.13,1.43,.88,57,0x775642,1.03,floor);
      }
      if (r >= 5) {
        add("cabinet", x + r - 1.15, z - r + 1.28, 1.3, .56, 48, kind===2?0xb7b7a2:0x786252, 1.65, floor);
        add("cabinet", x - r + 1.15, z - r + 1.28, 1.3, .56, 48, kind===3?0x6a6d64:0x8d6a50, 1.65, floor);
      }
      if (r >= 8) {
        add(
          "bed",
          x + side * (r - 2),
          z - 4,
          2,
          3,
          50,
          kind === 2 ? 0xe9e9d8 : 0x465854,
          1,
          floor,
        );
        add("bed", x - side * (r - 2), z + 4, 2, 3, 50, 0x884434, 1, floor);
      }
    }
    if(!peaceful(world.episode)){
      const mission=route.findIndex(p=>p.x===x&&p.z===z);
      for(const fixture of authoredRoom(site,mission)){
        // Keep authored furniture out of existing walls, stairs and loot.
        if(chunk.objects.some(o=>(o.floor??1)===1&&Math.abs(o.x-fixture.x)<(o.w+fixture.w)*.5+.22&&
          Math.abs(o.z-fixture.z)<(o.d+fixture.d)*.5+.22))continue;
        add(fixture.type,fixture.x,fixture.z,fixture.w,fixture.d,90,fixture.color,fixture.height,1);
      }
    }
    add("lamp", x - 4, z + r + 1, 0.3, 0.3, 60, 0x43423c, 4);
    if (kind === 12)
      for (const side of [-1, 1])
        add("pump", x + side * 4, z + r + 3, 1, 1, 80, 0xc43822, 2);
    if (kind === 13)
      for (const side of [-1, 1])
        add("cooling", x + side * 6, z - r - 6, 7, 7, 650, 0xb4afa0, 16);
    if (r >= 8)
      for (const side of [-1, 1]) {
        add("desk", x + side * (r - 2), z + side * 2, 2, 1, 50, 0x806248, 1);
        for (let j = 0; j < r / 2 - 2; j++)
          add(
            "wall",
            x + side * 4,
            z + side * (r - 1 - 2 * j),
            0.3,
            2,
            70,
            color,
            2.4,
          );
      }
    if (kind === 3)
      for (let i = -2; i <= 2; i++)
        add("barrier", x + 2 * i, z - r - 2, 1.9, 1, 240, 0x616052, 1.5);
    if (kind === 6)
      add("lighthouse", x - r - 2, z - 5, 3, 3, 520, 0xffddaa, 10);
    if ([1, 10].includes(kind))
      add("mast", x - r - 2, z - 5, 1.6, 1.6, 350, 0xaf3932, 12);
    if (kind === 0) add("plane", x + 14, z, 7, 6, 320, 0xcacbc1, 2);
    if ([3, 5, 7, 9].includes(kind))
      for (let i = 0; i < 5; i++)
        add("fence", x - 6 + i * 2, z - r - 3, 1.9, 0.25, 40, 0x916345, 1);
    if ([4, 8, 11].includes(kind))
      add("tank", x - r - 2, z - 4, 2, 2, 160, 0xb44b32, 2);
    if (x >= x0 && x < x0 + 32 && z >= z0 && z < z0 + 32) {
      const id = "site:" + x + "," + z;
      if (!collected.has(id) && !world.drops.some((d) => d.id === id))
        world.drops.push({
          x,
          z,
          type: kind % 2 ? "ammo" : "med",
          id,
          life: Infinity,
        });
      if (
        !generatedCars.has(id) &&
        (kind % 3 === 1 || !!site.urban && sample(sceneSeed,x,z,6734)>.81) &&
        shore(x + 4, z + r + 3) > 0
      ) {
        createCar(
          x + 4,
          z + r + 3,
          carColors[kind % carColors.length],
          Math.PI / 2,
          kind === 4 ? "pickup" : kind === 7 ? "van" : "sedan",
        );
        generatedCars.add(id);
      }
    }
  }
  if(!deferVisual)finishChunkVisual(chunk);
}
function finishChunkVisual(chunk:Chunk){
  landscape(chunk);
  surface(chunk,chunk.tiles);
  rebuildChunk(chunk);
  chunk.visualReady=true;
}
export function rebuildChunk(chunk: Chunk) {
  syncStoneMeshes(chunk);
  const batch = chunk.batch??=new VoxelBatch(6500,undefined,true);
  batch.begin();

  batch.offset = 0;
  for (const [x, y, z, w, h, d, c, bridge] of chunk.ground) {
    const cut = excavated.get(cell(x, z)) ?? 0;
    if (bridge || h === 3.2 || cut || (w<=.17&&d<=.17&&grassMark(collected,cell(x,z))==="ash")) continue;
    batch.box(x, y - cut, z, w, h, d, c);
  }
  const bridge=chunk.legacyBridge??[];
  if(bridge.length)for(const p of buildLegacyBridgeVisual(bridge,(x,z)=>{
    const i=Math.floor(x)-chunk.x0,j=Math.floor(z)-chunk.z0;
    const road=i>=0&&i<32&&j>=0&&j<32?chunk.groundSamples[i*32+j]?.road:undefined;
    const start=Math.abs(x-route[0].x)<5&&Math.abs(z-route[0].z-6)<12;
    return !start&&(road??roadDistance(x,z))>3.6;
  },(x,z)=>excavated.has(cell(x,z))))batch.box(p.x,p.y,p.z,p.w,p.h,p.d,p.color,0,0,0,p.surface);
  if(world.episode&&world.episode.step>=2&&episodeMap){
    const c=episodeMap.center, wx=c.x-14,wz=c.z-9;
    // The clinic has a real floor and visible board joints rather than bare soil.
    // The elevation is sampled on the flattened basin; planks are decorative,
    // never colliders, and belong to exactly one streamed chunk by centre.
    for(let i=0;i<24;i++)for(let j=0;j<4;j++){
      const x=wx-6.0+(i+.5)*.5,z=wz-5.8+(j+.5)*2.9;
      if(Math.floor(x/32)!==chunk.x0/32||Math.floor(z/32)!==chunk.z0/32)continue;
      batch.box(x,elevation(x,z)+.015,z,.485,.08,2.88,
        [0x858678,0x8d8c7e,0x969184,0x8a8b80][(i*7+j*3)%4],0,0,0,"wood");
    }
  }
  for(const wire of powerAt(chunk.x0/32,chunk.z0/32).cables)drawCable(batch,wire);
  const active = world.floor > 1 ? atBuilding(world.player) : undefined;
  const sceneSeed = seedKey(world.seed);
  for (const o of chunk.objects) {
    const { x, z, w, d, color, height } = o;

    const upper =
      active &&
      Math.max(Math.abs(x - active.x), Math.abs(z - active.z)) <= active.radius;
    if (o.floor && o.floor !== (upper ? world.floor : 1)) continue;
    batch.offset = elevation(x, z) + (upper ? (world.floor - 1) * 2.8 : 0);
    if (o.hp < o.maxHp && o.type!=="rock") {
      batch.box(x, 0.23, z, w + 0.22, 0.31, d + 0.22, 0x4c3a32);
    }
    if (o.type.startsWith("infra")) {
      if(o.type==="infraPole")batch.offset=0;
      drawInfrastructure(batch,o.type,x,z);
    } else if(["civicColumn","waterStand","railSignal","gardenPergola","industrialFrame","glassPavilion"].includes(o.type)){
      const ruin=!peaceful(world.episode),metal=ruin?0x635747:color;
      batch.box(x,.13,z,2.41,.26,2.32,0x827d70);
      if(o.type==="waterStand"){
        for(const a of [-1,1])for(const b of [-1,1])batch.box(x+a*.72,1.48,z+b*.72,.19,2.86,.19,metal);
        for(let i=0;i<5;i++){
          const d=i===0||i===4?1.86:2.25;
          batch.box(x,3.11+i*.40,z,d,.40,d,i===4?0x75837b:metal);
        }
        batch.box(x+.39,5.1,z,.17,.55,.16,metal);
      }else if(o.type==="railSignal"){
        batch.box(x,1.89,z,.19,3.69,.2,metal);
        batch.box(x,3.86,z,.81,1.24,.27,0x464941);
        for(let i=0;i<3;i++)batch.box(x,3.49+i*.36,z+.153,.21,.23,.06,
          ruin?0x786952:[0x758067,0xc0ad66,0xa46e4c][i]);
        batch.box(x+.69,3.51,z,1.25,.12,.19,metal);
      }else if(o.type==="gardenPergola"){
        for(const a of [-1,1])for(const b of [-1,1])batch.box(x+a*.93,1.31,z+b*.87,.17,2.51,.17,metal);
        for(let i=-2;i<=2;i++)if(!ruin||i!==1)batch.box(x+i*.49,2.61,z,.21,.20,2.42,metal);
        batch.box(x,.52,z+.54,1.69,.19,.59,0x8c785a);
      }else if(o.type==="industrialFrame"){
        for(const a of [-1,1]){
          batch.box(x+a*.79,1.87,z,.31,3.48,.65,metal);
          batch.box(x+a*.79,2.08,z+.34,.09,2.56,.09,0x95836a);
        }
        batch.box(x,3.62,z,2.02,.35,.60,metal);
        if(!ruin)batch.box(x+.37,3.12,z,.17,.81,.36,0x807056);
      }else if(o.type==="glassPavilion"){
        for(const a of [-1,1])batch.box(x+a*.85,1.26,z-.73,.12,2.47,.12,metal);
        batch.box(x,.96,z-.73,1.85,1.53,.08,ruin?0x536663:0x799792);
        batch.box(x,2.53,z,ruin?1.58:2.23,.14,1.99,metal);
        if(!ruin)batch.box(x,2.62,z,2.04,.04,1.78,0x839d99);
      }else{
        batch.box(x,.32,z,1.55,.37,1.57,0x9b8e73);
        batch.box(x,1.74,z,.92,2.51,.95,metal);
        batch.box(x,3.11,z,1.11,.26,1.12,0xa7997d);
        if(!ruin)batch.box(x,3.49,z,.64,.59,.65,metal);
        batch.box(x,1.21,z+.52,.51,.49,.09,0x625747);
      }
    } else if(o.type==="infillParked"||o.type==="wreck"){
      // Same authored car silhouette, scaled to the existing static prop.
      // This is still ordinary scenery; no duplicate moving/saved vehicle.
      const wreck=o.type==="wreck",sx=w/2.3,sz=d/4.2,sign=wreck?1:-1;
      for(const part of staticVehicleArt(color,wreck,!lowPower))batch.box(
        x+sign*part.x*sx,part.y,z+sign*part.z*sz,part.w*sx,part.h,part.d*sz,part.color,
        sign<0?Math.PI:0,part.pitch,part.roll,vehicleSurface(part.tag),"vehicle");
    } else if (o.type==="factoryPress"){
      batch.box(x,.57,z,w,1.14,d,color);
      batch.box(x,height-.24,z,w,.48,d*.67,0x59665f);
      for(const s of [-1,1])batch.box(x+s*w*.41,height*.5,z,.29,height,d*.48,0x526159);
      batch.box(x,1.48,z,w*.82,.30,d*.84,0x817953);
      batch.box(x,2.4,z,w*.31,.81,d*.29,0x99978a);
    } else if(o.type==="factoryLine"){
      batch.box(x,.46,z,w,.90,d,0x505751);
      for(let j=0;j<7;j++)batch.box(x,.96,z-d*.42+j*d*.14,w*.91,.15,.23,0x8c8d82);
      batch.box(x,.89,z,w*.28,.36,d*.47,color);
    } else if(o.type==="factoryStack"){
      for(let j=0;j<8;j++){
        const s=w*(1-j*.074);
        batch.box(x,(j+.5)*height/8,z,s,height/8,s,j===6?0xa99279:color);
      }
    } else if (o.type === "bed") {
      if(o.maxHp===9000){
        for(const p of medicalBed(w,d,color))batch.box(x+p.x,p.y,z+p.z,p.w,p.h,p.d,p.color,0,0,0,p.surface);
      }else{
        batch.box(x,.33,z,w,.65,d,0x563831,0,0,0,"wood");
        batch.box(x,.78,z,w,.3,d,color,0,0,0,"fabric");
        batch.box(x,.99,z-d/3,w*.825,.2,d*.216,0xe4dec6,0,0,0,"fabric");
      }
    } else if (o.type === "pump") {
      batch.box(x, 0.8, z, 1, 1.6, 0.8, color);
      batch.box(x, 1.3, z + 0.41, 0.8, 0.42, 0.04, 0x26373e);
      batch.box(x, 1.7, z, 1.2, 0.22, 1, 0xeee7d7);
      batch.box(x, 3.8, z, 5, 0.3, 4, color);
      batch.box(x, 2.5, z - 0.5, 0.2, 2.5, 0.2, 0xdacdb9);
    } else if (o.type === "cooling") {
      for (let i = 0; i < 16; i++) {
        const w = 5 + Math.pow((i - 11) / 6, 2);
        batch.box(
          x,
          i + 0.5,
          z,
          w,
          1,
          w,
          i === 14 || i === 11 ? 0xbd4833 : color,
        );
      }
      batch.box(x, 16, z, 4.6, 0.1, 4.6, 0x303336);
    } else if (o.type === "barrier") {
      batch.box(x, 0.65, z, 1.9, 1.3, 1, color);
      batch.box(x, 1.38, z, 1.95, 0.2, 1.1, 0xa59983);
    } else if (o.type === "lighthouse") {
      for (let i = 0; i < 6; i++)
        batch.box(
          x,
          i * 1.35 + 0.68,
          z,
          3 - i * 0.23,
          1.36,
          3 - i * 0.23,
          i % 2 ? 0xa5352c : 0xe6ddba,
        );
      batch.box(x, 8.35, z, 3, 0.32, 3, 0x3e4543);
      const lens=streetLens(o,sceneSeed,peaceful(world.episode))!;
      batch.box(x+lens.dx,lens.y,z,lens.w,lens.h,lens.d,lens.color);
      batch.box(x, 9.8, z, 2.4, 0.4, 2.4, 0x963824);
    } else if (o.type === "plane") {
      batch.box(x, 1, z, 1, 1, 6, color);
      batch.box(x, 1, z, 7, 0.25, 1.5, color);
      batch.box(x, 1.6, z + 1, 0.8, 0.5, 1.4, 0x344055);
      batch.box(x, 1.7, z - 2.6, 0.3, 1.4, 0.8, 0xb74a2b);
      for (const a of [-1, 1]) {
        batch.box(x + 3 * a, 1.1, z, 0.55, 0.32, 1.5, 0xc14729);
        batch.box(x + a, 0.45, z, 0.3, 0.85, 0.7, 0x242323);
      }
    } else if (o.type === "cabinet") {
      batch.box(x,.83,z,w,1.66,d,color);
      batch.box(x,1.68,z,w+.06,.09,d+.06,0x45473c);
      for(let shelf=0;shelf<3;shelf++) {
        batch.box(x,.33+shelf*.45,z+d*.52,w*.91,.035,.04,0x3e3a32);
        batch.box(x,.46+shelf*.45,z+d*.54,w*.4,.043,.063,0xb2a58a);
      }
    } else if (o.type === "playgroundSwing") {
      const rail=0x5b8d77;
      batch.box(x,2.55,z,2.63,.13,.15,color);
      for(const side of [-1,1]){
        for(const zDir of [-1,1])
          batch.box(x+side*1.14,1.30,z+zDir*.355,.12,2.60,.12,rail,0,
            Math.atan2(-zDir*.71,2.50));
        batch.box(x+side*1.14,.77,z,.11,.11,.93,color);
      }
    } else if (o.type === "bench") {
      batch.box(x,.48,z,w,.16,d,color);
      for(const a of [-1,1])batch.box(x+a*.54,.21,z,.15,.41,.42,0x5a4a39);
    } else if (o.type === "bundle") {
      for(let i=0;i<4;i++)batch.box(x+(i%2?.16:-.16),.15+Math.floor(i/2)*.24,z,.24,.22,.62,i%2?0xa58055:color);
      batch.box(x,.54,z,.74,.065,.63,0x655149);
    } else if (o.type === "canopy") {
      for(const a of [-1,1]) for(const b of [-1,1])
        batch.box(x+a*1.72,1.12,z+b*.57,.14,2.23,.14,0x635444);
      batch.box(x,2.29,z,w,.12,d,color);
      batch.box(x,2.41,z+.36,w*.93,.10,d*.49,0x939181);
    } else if (o.type === "hearth") {
      batch.box(x,.69,z,1.19,1.38,1.08,color);
      batch.box(x,.87,z+.55,.56,.52,.06,0x332a28);
      batch.box(x,1.52,z,1.23,.15,1.14,0x93867a);
      batch.box(x+.33,1.93,z-.36,.26,.81,.28,0x756a5a);
    } else if (o.type === "table") {
      batch.box(x,1.01,z,w,.14,d,color);
      for(const a of [-1,1]) for(const b of [-1,1])
        batch.box(x+a*.57,.47,z+b*.31,.11,.97,.11,0x5a4434);
      if(!lowPower) {
        batch.box(x-.28,1.12,z+.14,.26,.10,.26,0xc0ad76);
        batch.box(x+.3,1.14,z-.17,.13,.15,.13,0x587270);
        batch.box(x+.25,1.11,z+.19,.34,.06,.24,0xb4966d);
      }
    } else if (o.type === "desk") {
      batch.box(x, 1, z, 2, 0.2, 1, color);
      batch.box(x, 1.35, z, 0.7, 0.52, 0.2, 0x293f47);
      if (!lowPower) {
        batch.box(x-.56,1.14,z+.18,.36,.069,.29,0xc0ad89);
        batch.box(x+.54,1.17,z-.12,.19,.14,.19,0x665144);
      }
      for (const a of [-1, 1])
        batch.box(x + a * 0.8, 0.5, z, 0.15, 1, 0.8, color);
    } else if (o.type === "rock") {
      // Its surface is emitted by landscape(), with the other stones.
      continue;
    } else if (o.type === "tank") {
      batch.box(x, height * 0.4, z, w, height * 0.8, d, color);
      batch.box(
        x,
        height * 0.88,
        z,
        w * 0.73,
        height * 0.24,
        d * 0.7,
        0x70695e,
      );
      batch.box(x, 1, z, 2.04, 0.32, 2.04, 0xddd5bb);
    } else if(o.type==="door"){
      if(upper){
        batch.box(x,.52,z,w,1.04,d,color);
        batch.box(x,1.05,z,w+.14,.12,d+.14,0x393e40);
      }else drawDoorFrame(o,(...args)=>batch.box(...args));
    } else if(o.facade&&!upper&&(o.type==="wall"||o.type==="window")){
      drawUrbanGroundFace((dx,y,dz,ow,oh,od,c,material)=>batch.box(x+dx,y,z+dz,ow,oh,od,c,0,0,0,material),o.facade,w,d,o.type,
        world.openDoors.has(o.id),o.hp<o.maxHp*.50,sample(sceneSeed,x,z,8687),
        peaceful(world.episode)?0:buildingDecay(sceneSeed,x,z));
    } else if (o.type === "window") {
      batch.box(x, 0.57, z, w, 1.14, d, color);
      batch.box(x, 2.38, z, w, 0.44, d, color);
      batch.box(x, 1.62, z, w * 0.9, 1, d * 0.9, 0x3e5962);
      for (const a of [-1, 0, 1])
        batch.box(
          x + (w > d ? a * 0.91 : 0),
          1.6,
          z + (d > w ? a * 0.91 : 0),
          w > d ? 0.12 : 0.45,
          1.15,
          d > w ? 0.12 : 0.45,
          0xe6cf9d,
        );
      batch.box(x, 1.1, z, w + 0.2, 0.12, d + 0.2, 0xe0c49c);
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
      const lens=streetLens(o,sceneSeed,peaceful(world.episode))!;
      batch.box(x+lens.dx,lens.y,z,lens.w,lens.h,lens.d,lens.color);
    } else if (o.type === "pine" || o.type === "tree") {
      // Textured trunk, roots and branches share the existing plant layer.
      // Keep the solid prop and use a thin hidden axis for its local shadow.
      batch.box(x,height*.32,z,.15,height*.64,.15,0x4e3d30);
    } else if (isEquipment(o.type)) {
      for(const [dx,y,dz,bw,bh,bd,shade,angle] of equipmentParts(o.type,color,lowPower))
        batch.box(x+dx,y,z+dz,bw,bh,bd,shade,angle,0,0,undefined,"vehicle");
    } else if (o.type === "bush") {
      batch.box(x, 0.4, z, 1.4, 0.75, 1.2, color);
      batch.box(x, 0.85, z, 0.85, 0.35, 0.8, 0x6b9346);
    } else if (o.type === "wall" || o.type==="compoundWall") {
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

      if (
        collected.has(o.id + "/parts") ||
        [...collected].some((k) => k.startsWith(o.id + "/"))
      )
        batch.box(x, 1.12, z, 1, 0.06, 1, 0x35281d);
      else batch.box(x, 1.12, z, 0.2, 0.08, d, 0xc38d58);
    } else if(o.type==="officeDesk"){
      batch.box(x,.83,z,w,.16,d,0x95816b);
      for(const side of [-1,1])batch.box(x+side*.66,.45,z,.17,.77,d*.82,0x716c62);
      batch.box(x-.28,.98,z-.16,.57,.17,.32,0xc0b89f);
      batch.box(x-.28,1.22,z-.19,.52,.36,.33,0xb0a993);
      batch.box(x-.28,1.23,z-.015,.42,.27,.055,0x42625d);
      batch.box(x+.32,.94,z+.25,.38,.07,.17,0xc0b69d);
      batch.box(x+.64,.925,z+.18,.20,.045,.30,0xdbd1b3);
    } else if(o.type==="parkLamp"){
      const quiet=peaceful(world.episode), old=parkLampAge(sceneSeed,o,quiet);
      const lens=streetLens(o,sceneSeed,quiet);
      batch.box(x,.18,z,.39,.33,.39,0x686b67);
      batch.box(x,height*.49,z,.13,height,.13,old>.58?0x685747:color);
      batch.box(x+.26,height-.08,z,.64,.105,.115,color);
      if(lens)batch.box(x+lens.dx,lens.y,z,lens.w,lens.h,lens.d,lens.color);
      else batch.box(x+.40,height-.28,z,.05,.27,.058,0x675644);
    } else if(o.type==="trafficLight"){
      const powered=peaceful(world.episode), old=powered?0:sample(sceneSeed,x,z,9943);
      batch.box(x,.19,z,.36,.35,.36,0x636662);
      batch.box(x,height*.5,z,.12,height,.13,old>.60?0x665848:color);
      batch.box(x,height-.28,z,.31,.72,.24,old>.68?0x4b4339:0x393e3d);
      batch.box(x,height-.07,z+.13,.13,.14,.035,powered?0x8c4336:0x4a3733);
      batch.box(x,height-.29,z+.13,.13,.14,.035,powered?0x8c7240:0x4e4734);
      if(old<.82)batch.box(x,height-.50,z+.13,.14,.13,.036,powered?0x72a676:0x40473c);
    } else if(o.type==="repairBench"||o.type==="documentDesk"||o.type==="relayConsole"){
      batch.box(x,.48,z,w-.22,.85,d-.17,color);
      batch.box(x,.95,z,w,.16,d,0x9e8e75);
      if(o.type==="relayConsole"){
        batch.box(x,1.25,z-.22,w-.15,.42,.35,0x364b48);
        for(let i=0;i<5;i++){
          batch.box(x+(i-2)*.34,1.33,z-.03,.21,.21,.035,i%2?0xa6a96b:0x79977d);
          batch.box(x+(i-2)*.34,1.13,z+.02,.08,.07,.07,0xc0ad72);
        }
      } else {
        for(let i=0;i<3;i++)batch.box(x+(i-1)*.52,1.08,z-.15,.34,.06,.36,o.type==="documentDesk"?0xc8be9f:0x626568);
        if(o.type==="repairBench")batch.box(x+.65,1.13,z+.17,.38,.27,.25,0x4d5652);
      }
    } else if(o.type==="supplyShelf"||o.type==="medicalCabinet"||o.type==="batteryRack"){
      for(const a of [-1,1])batch.box(x+a*(w*.45),height*.5,z,.1,height,d,color);
      for(let j=0;j<3;j++){
        const h=.24+j*(height-.35)/3;
        batch.box(x,h,z,w,.12,d,0x818478);
        for(let i=0;i<3;i++)batch.box(x+(i-1)*w*.29,h+.20,z,w*.23,.26,d*.75,
          o.type==="medicalCabinet"?0xc5c5b7:o.type==="batteryRack"?0x4d554f:0x8c704a);
      }
      batch.box(x,height,z,w,.11,d,color);
    } else if(o.type==="aidTrolley"){
      for(const a of [-1,1])for(const b of [-1,1])batch.box(x+a*w*.4,.11,z+b*d*.4,.17,.22,.17,0x343b3c);
      batch.box(x,.43,z,w-.08,.12,d-.08,0x979e99);
      batch.box(x,.94,z,w,.13,d,color);
      batch.box(x-.28,1.08,z,.40,.15,.4,0xc3b59f);
      batch.box(x+.34,1.09,z,.34,.19,.3,0xe0dbca);
    } else if(o.type==="marketBooth"){
      batch.box(x,.13,z,w,.25,d,0x77756a);
      batch.box(x,.67,z,w-.25,1.1,d-.28,0x7d6954);
      batch.box(x,1.23,z+d*.33,w+.06,.17,d*.4,0x9b8162);
      for(const a of [-1,1])for(const b of [-1,1])
        batch.box(x+a*(w*.43),1.72,z+b*(d*.43),.14,2.8,.14,0x56514a);
      for(let i=0;i<8;i++)batch.box(x+(i-3.5)*w/8,2.69,z,w/8+.02,.14,d+.55,i%2?color:0xc2b7a1);
      batch.box(x-.45,1.43,z+d*.32,.42,.3,.38,0x9eae5a);
      batch.box(x+.45,1.43,z+d*.32,.45,.28,.4,0xb88a55);
    } else if(o.type==="civicFountain"){
      batch.box(x,.18,z,w,.36,d,0x91968e);
      batch.box(x,.42,z,w-.48,.16,d-.48,0x507f8a);
      for(const a of [-1,1]){
        batch.box(x+a*(w*.46),.56,z,.42,.58,d,0xb3ada0);
        batch.box(x,.56,z+a*(d*.46),w,.58,.42,0xb3ada0);
      }
      batch.box(x,.68,z,1.25,1.15,1.25,0xafa79a);
      batch.box(x,1.27,z,2.3,.18,2.3,0xbcc0b2);
      batch.box(x,1.4,z,1.92,.1,1.92,0x719599);
      batch.box(x,1.55,z,.27,.25,.27,0xd4cbb4);
    } else if(o.type==="memorial"){
      batch.box(x,.21,z,w,.42,d,0x77756f);
      batch.box(x,.53,z,w*.78,.29,d*.79,0x9a8d7e);
      batch.box(x,2.78,z,1.2,4.4,1.1,color);
      batch.box(x,5.13,z,.91,.34,.86,0xbbb2a1);
      batch.box(x,.98,z+d*.3,1.52,.46,.12,0x6a6860);
      for(let i=0;i<4;i++)batch.box(x,.87+i*.1,z+d*.33,1.12,.025,.02,0xc0ad85);
    } else if(o.type.startsWith("streetStop")){
      const vertical=o.type[10]==="V", side=o.type.endsWith("P")?1:-1;
      const t=(u:number,y:number,v:number,ww:number,hh:number,dd:number,c:number)=>{
        if(vertical)batch.box(x+v*side,y,z+u,dd,hh,ww,c);
        else batch.box(x+u,y,z+v*side,ww,hh,dd,c);
      };
      t(0,.085,0,6.04,.17,1.94,0x92908a);
      for(const a of [-1,1])for(const v of [-.65,.64])t(a*2.61,1.38,v,.15,2.62,.15,color);
      t(0,2.67,0,6.1,.18,1.96,color);
      t(0,1.53,.71,5.51,1.70,.09,0x688d91);
      t(0,.61,.41,4.55,.14,.56,0xa6906f);
      t(-2.51,1.53,.67,.67,.94,.13,0xc3bca7);
      for(let j=0;j<4;j++)t(-2.51,1.23+j*.169,.581,.48,.038,.045,j===3?0x566d74:0x84836a);
    } else if(o.type==="stopMarker"){
      batch.box(x,1.3,z,.11,2.6,.11,color);
      batch.box(x,2.62,z,.58,.48,.105,0x496b7c);
      batch.box(x,2.61,z+.066,.37,.22,.025,0xdedbc3);
      for(const a of [-1,1])batch.box(x+a*.093,2.61,z+.09,.07,.07,.015,0x465b63);
    } else if(o.type==="urbanSandpit"){
      batch.box(x,.12,z,w,.16,d,0xaf9e74,0,0,0,"soil");
      for(const a of [-1,1]){
        batch.box(x+a*(w*.5-.09),.23,z,.18,.27,d,0x9c8058,0,0,0,"wood");
        batch.box(x,.23,z+a*(d*.5-.09),w,.27,.18,0x9c8058,0,0,0,"wood");
      }
      batch.box(x-.28,.24,z+.15,.26,.23,.30,0x9c6849);
    } else if(o.type==="urbanBikeRack"){
      const v=d>w;
      for(let i=-1;i<=1;i++){
        const a=i*.60;
        for(const b of [-1,1])batch.box(x+(v?b*.38:a),.36,z+(v?a:b*.38),.085,.71,.085,color,0,0,0,"metal");
        batch.box(x+(v?0:a),.70,z+(v?a:0),v?.83:.085,.09,v?.085:.83,color,0,0,0,"metal");
      }
    } else if(o.type==="urbanKiosk"){
      const wall=!peaceful(world.episode)?0x73695a:color;
      batch.box(x,1.10,z,w,2.2,d,wall);
      batch.box(x,2.29,z,w+.32,.21,d+.33,0x646a61);
      batch.box(x+w*.5+.035,1.45,z,.07,.86,d*.7,0x547378,0,0,0,"glass");
      batch.box(x+w*.5+.23,1.02,z,.43,.13,d*.75,0xb4a387);
      batch.box(x+w*.5+.34,2.05,z,.7,.14,d*.77,wall);
      batch.box(x-w*.5-.047,1.08,z,.07,1.94,.86,0x555b54);
      for(const a of [-1,1])batch.box(x+.15,1.18,z+a*(d*.5+.04),w*.65,.58,.07,0x687a79,0,0,0,"glass");
    } else if(o.type==="urbanBin"){
      batch.box(x,.42,z,w,.73,d,color);
      batch.box(x,.80,z,w+.075,.12,d+.068,0x777e70);
      batch.box(x,.81,z,w*.63,.12,d*.65,0x4b514c);
    } else if(o.type==="sportHoopP"||o.type==="sportHoopN"){
      const a=o.type.endsWith("P")?-1:1;
      batch.box(x,1.55,z,.19,3.12,.19,color);
      batch.box(x+a*.46,2.99,z,.98,.145,.12,color);
      batch.box(x+a*.97,2.94,z,.10,.55,.91,0xd1c4a3);
      batch.box(x+a*1.16,2.67,z,.41,.068,.07,0xa36146);
      for(const side of [-1,1])batch.box(x+a*1.36,2.61,z+side*.12,.07,.089,.25,0xa36146);
    } else if(o.type==="playTower"){
      for(const a of [-1,1])for(const b of [-1,1])
        batch.box(x+a*.82,1.14,z+b*.73,.15,2.20,.15,0x8d7160);
      batch.box(x,1.26,z,1.87,.17,1.78,color);
      for(let j=0;j<5;j++)batch.box(x+.96+(.23*j),1.16-.212*j,z,.29,.12,.58,0xbe8a51);
      for(let j=0;j<4;j++)batch.box(x,2.22+j*.195,z,2.27-j*.4,.26,2.18,0x9b624c);
      batch.box(x-.93,1.54,z,.15,.48,1.66,0x628386);
    } else if(o.type==="playSwing"){
      for(const a of [-1,1])for(const b of [-1,1])
        batch.box(x+a*1.19,1.08,z+b*.49,.105,2.15,.105,color);
      batch.box(x,2.23,z,2.58,.12,1.06,0x739290);
      for(const a of [-1,1]){
        batch.box(x+a*.56,.83,z,.66,.095,.34,0xab7b56);
        for(const b of [-1,1])batch.box(x+a*.56+b*.23,1.53,z,.026,1.37,.024,0x535e5c);
      }
    } else if(o.type==="transitShelter"){
      batch.box(x,.12,z,w,.24,d,0x99978c);
      for(const a of [-1,1])batch.box(x+a*(w*.45),1.46,z-d*.38,.15,2.65,.15,color);
      batch.box(x,1.55,z-d*.44,w-.18,1.92,.13,0x658387);
      batch.box(x,2.8,z,w+.36,.18,d+.36,color);
      batch.box(x,.56,z-d*.3,w*.76,.13,.72,0x8b765d);
      batch.box(x+w*.39,1.96,z-d*.36,.44,.69,.08,0xc4bda9);
    } else if(o.type==="urbanClock"){
      batch.box(x,.13,z,1.18,.25,1.15,0x817e73);
      batch.box(x,.33,z,.82,.22,.82,0x9a9587);
      batch.box(x,1.68,z,.26,2.75,.26,color);
      batch.box(x,3.54,z,1.10,1.04,.47,color);
      batch.box(x,4.11,z,1.33,.16,.68,0x536663);
      for(const dir of [-1,1]){
        const face=z+dir*.25;
        batch.box(x,3.54,face,.82,.78,.024,0xcac1a3);
        batch.box(x,3.69,face+dir*.019,.046,.30,.02,0x39402f);
        batch.box(x+.103,3.54,face+dir*.019,.23,.043,.02,0x39402f);
      }
    } else if(o.type==="streetSign"){
      batch.box(x,height*.50,z,.11,height,.10,0x666967);
      batch.box(x,height-.2,z,1.27,.39,.12,color);
      for(const a of [-.36,0,.33])batch.box(x+a,height-.22,z+.075,.21,.045,.02,0xcfd7cf);
    } else if(o.type==="urbanPlanter"){
      batch.box(x,.32,z,w,.59,d,color);
      batch.box(x,.63,z,w+.14,.12,d+.12,0x9b997f);
      batch.box(x,.72,z,w*.82,.23,d*.79,0x52654a);
    } else if(o.type==="runwayLamp"){
      batch.box(x,height*.50,z,.11,height,.11,0x575955);
      batch.box(x,height-.05,z,.26,.16,.29,color);
    } else if(o.type==="baseShed"){
      batch.box(x,height*.49,z,w,height,d,color);
      batch.box(x,height-.11,z,w+.16,.24,d+.24,0x595c5c);
      batch.box(x,height*.48,z+d*.52,w-.56,height*.78,.15,0x585d59);
      for(let j=1;j<5;j++)batch.box(x,height*j*.158,z+d*.55,w-.47,.054,.03,0x7d7e6f);
    } else if(o.type.startsWith("story")) {
      if(world.openDoors.has(o.id))continue;
      if(["storyFence","storyQuarantine","storyHatch","storyMainGate"].includes(o.type)){
        const horizontal=w>d;
        const span=Math.max(w,d), posts=Math.max(2,Math.ceil(span/.48));
        for(let i=0;i<=posts;i++){
          const a=-span/2+span*i/posts;
          batch.box(x+(horizontal?a:0),height*.52,z+(horizontal?0:a),
            i===0||i===posts?.15:.07,height,.10,i===0||i===posts?0x535950:color);
        }
        for(const y of [.23,.76,1.42,2.01])
          batch.box(x,y,z,horizontal?w:.095,.055,horizontal?.095:d,0x64695e);
        if(o.type==="storyMainGate")batch.box(x,.95,z,w,.73,.11,0x857348);
      } else if(o.type==="storyTent"){
        batch.box(x,height*.51,z,w,height,d,color,0,0,0,"fabric");
        const horizontal=w>d,span=Math.max(w,d),panels=Math.max(2,Math.ceil(span/2.1));
        for(let i=0;i<=panels;i++){
          const a=-span*.5+span*i/panels;
          batch.box(x+(horizontal?a:0),height*.52,z+(horizontal?0:a),
            horizontal?.07:w+.08,height*.95,horizontal?d+.08:.07,
            i===0||i===panels?0x646e60:0x909a83,0,0,0,i===0||i===panels?"paintedMetal":"fabric");
        }
        batch.box(x,.18,z,w+.03,.12,d+.03,0x504b3a,0,0,0,"fabric");
        batch.box(x,height-.11,z,w+.04,.07,d+.04,0xb7af8e,0,0,0,"fabric");
      } else if(o.type==="storyIV"||o.type==="storyWardCabinet"||o.type==="storyMedicalTrolley"||o.type==="storyMedicalBoard"){
        for(const p of medicalEquipment(o.type,w,d,color))batch.box(x+p.x,p.y,z+p.z,p.w,p.h,p.d,p.color,0,0,0,p.surface);
      } else if(o.type==="storyTower"){
        for(const a of [-1,1])for(const b of [-1,1])
          batch.box(x+a*1.16,2.1,z+b*1.16,.19,4.2,.19,0x52544b);
        batch.box(x,3.98,z,3.31,.24,3.31,color);
        batch.box(x,4.95,z,3.49,.18,3.48,0x777960);
        batch.box(x,4.49,z+1.55,3.25,.78,.12,0x514d40);
        batch.box(x,4.48,z-1.55,3.25,.77,.13,0x514d40);
      } else if(o.type==="storySupplies"){
        for(const a of [-1,1]){
          batch.box(x+a*.54,.47,z,.83,.88,1.15,color);
          batch.box(x+a*.54,.90,z,.86,.10,1.19,0xaa9161);
          batch.box(x+a*.54,.46,z+.59,.28,.13,.025,0xd4c59f);
        }
      } else if(o.type==="storySign"){
        batch.box(x,.84,z,.14,1.64,.18,0x6a6b60);
        batch.box(x,1.47,z,1.34,.66,.13,color);
        for(let i=0;i<3;i++)batch.box(x,1.33+i*.12,z+.075,.75,.035,.02,0x333632);
      } else if(o.type==="storyWreck"){
        batch.box(x,.63,z,w,.83,d,color,-.08);
        batch.box(x-1.03,1.26,z,1.37,.64,1.84,0x445257,-.13);
        batch.box(x+.24,1.41,z,1.82,.83,1.98,0xa9a595,-.09);
        batch.box(x+.22,.89,z+1.02,1.73,.18,.07,0x8e4a35,-.09);
        batch.box(x+.19,1.60,z+1.03,.19,.47,.03,0x9c4631);
        batch.box(x+.19,1.60,z+1.046,.59,.15,.03,0x9c4631);
        for(const a of [-1.4,1.4])batch.box(x+a,.31,z+.96,.68,.59,.32,0x262925);
      } else {
        batch.box(x,height*.48,z,w,height,d,color,.34);
        batch.box(x+.11,height+.09,z-.12,w*.66,.17,d*.72,0x8e7863,-.24);
      }
    } else if (o.type === "fence") {
      batch.box(x, 0.55, z, 0.2, 1.1, 0.22, color);
      batch.box(x, 0.8, z, w, 0.18, 0.22, color);
      batch.box(x, 0.35, z, w, 0.18, 0.22, color);
    }
  }

  batch.end();
  rebuildPlants(chunk);
  chunk.dirty = false;
}

let previousSector="",lastWork=-Infinity;
let motion:{x:number;z:number;t:number;vx:number;vz:number}|undefined;
let stats={collisionLoads:0,speculativeLoads:0,optionalPaints:0,urgentPaints:0,boundaryPeak:0};
export const worldStreamStats=()=>({...stats});
export let lastCX = Infinity;
export let lastCZ = Infinity;

export function resetWorldChunks(){
  clearTerrainPrefetch();
  clearPendingTireTracks();
  for(const chunk of chunks.values()){
    disposePlants(chunk);chunk.land?.dispose();chunk.water?.dispose();chunk.batch?.dispose();
  }
  chunks.clear();heights.clear();clearRoadCuts();lastCX=lastCZ=Infinity;previousSector="";lastWork=-Infinity;motion=undefined;stats={collisionLoads:0,speculativeLoads:0,optionalPaints:0,urgentPaints:0,boundaryPeak:0};
}
/** Evict a chunk and release only the corners for which no remaining chunk
 * is an owner. Shared height samples used by the mandatory ring stay live. */
function trimStreamChunks(cx:number,cz:number,approaching:readonly {x:number;z:number}[],keepVisible?:(chunk:Chunk)=>boolean){
  for(const [key,chunk] of chunks){
    const x=Math.floor(chunk.x0/CHUNK),z=Math.floor(chunk.z0/CHUNK);
    if(keepStreamChunk(x,z,cx,cz,approaching)||keepVisible?.(chunk))continue;
    disposePlants(chunk);
    chunk.land?.dispose();chunk.water?.dispose();chunk.batch?.dispose();
    chunks.delete(key);finishPendingChunk(key);dropRoadCuts(key);
    dropUnownedCorners(x,z,CHUNK,(a,b)=>chunks.has(a+","+b),(px,pz)=>heights.delete(cell(px,pz)));
  }
}
export function updateWorld(prefetch=false,paintDeferred=false,collisionOnly=false) {
  let cx = Math.floor(world.player.x / CHUNK);
  let cz = Math.floor(world.player.z / CHUNK);

  const first=!Number.isFinite(lastCX)||!Number.isFinite(lastCZ);
  const crossed=cx!==lastCX||cz!==lastCZ;
  const jump=first||Math.max(Math.abs(cx-lastCX),Math.abs(cz-lastCZ))>1;
  let loaded=false;
  if (crossed) {
    const start=performance.now();
    if(jump)motion=undefined;
    lastCX = cx;
    lastCZ = cz;

    for (let x = cx - 1; x <= cx + 1; x++) {
      for (let z = cz - 1; z <= cz + 1; z++) {
        const key = x + "," + z;

        if(!chunks.has(key)){
          createChunk(x,z,!jump);
          if(!jump)stats.collisionLoads++;
          loaded=true;
        }
      }
    }

    // A diagonal look-ahead prepares the intermediate and final rings.
    // Crossing the first axis must not discard the final corner, only to
    // regenerate it at the next edge. The current vehicle velocity is
    // accurate even inside a fixed collision step; walkers use the last
    // measured motion until the display frame updates it below.
    const p=world.player,car=p.car;
    const next=jump?[]:approachingChunks(p.x,p.z,car?.vx??motion?.vx??0,car?.vz??motion?.vz??0,CHUNK);
    trimStreamChunks(cx,cz,next);

    const sector=Math.round(world.player.x/sectorSize)+":"+Math.round(world.player.z/sectorSize);
    if(sector!==previousSector){previousSector=sector;pruneRegion(world.player);}
    world.drops = world.drops.filter(
      (d) => !d.id || dist(world.player, d) < 85,
    );
    if(!jump)stats.boundaryPeak=Math.max(stats.boundaryPeak,performance.now()-start);
  }

  // The simulation always has all nine collision chunks before its next
  // tick. Uploading decorative meshes inside that fixed step would repeat
  // expensive GPU work during frame catch-up, so leave this to the renderer.
  if(collisionOnly&&!jump)return;
  const car=world.player.car,{x,z}=world.player,t=world.elapsed;
  if(!motion||t<motion.t)motion={x,z,t,vx:0,vz:0};
  else if(t>motion.t){
    const dt=t-motion.t;
    motion={x,z,t,vx:(x-motion.x)/dt,vz:(z-motion.z)/dt};
  }
  const vx=car?.vx??motion.vx,vz=car?.vz??motion.vz;
  const approaching=approachingChunks(x,z,vx,vz,CHUNK);
  const ahead=nextBoundarySeconds(x,z,vx,vz,CHUNK);
  const visible=(c:Chunk)=>
    Math.abs(c.x0 + 16 - x) < camera.orthoRight! + 21 &&
    Math.abs(c.z0 + 16 - z) < camera.orthoTop! * 1.42 + 24;
  // If the player steers toward another edge before crossing this one,
  // discard obsolete speculative chunks before they consume the 16-chunk
  // budget. Preserve any already visible geometry until it leaves the
  // conservative view margin. When stopped, keep existing bounded work
  // (no new requested ring) so stop-and-go traffic doesn't churn it.
  if(approaching.length&&chunks.size>9)trimStreamChunks(cx,cz,approaching,c=>!!c.visualReady&&visible(c));
  for(const p of approaching)if(!chunks.has(p.x+","+p.z))requestTerrain(p.x,p.z);
  const within=(c:Chunk)=>Math.max(Math.abs(c.x0/32-cx),Math.abs(c.z0/32-cz))<=1;
  const ordered=[...chunks.values()].sort((a,b)=>Math.hypot(a.x0+16-x,a.z0+16-z)-Math.hypot(b.x0+16-x,b.z0+16-z));
  // A visible collision chunk must never leave a hole in the scene. The
  // look-ahead normally builds it long before this emergency path is needed.
  for(const c of ordered)if(!c.visualReady&&within(c)&&(visible(c)||c.key===cx+","+cz)){
    finishChunkVisual(c);loaded=true;stats.urgentPaints++;
  }
  if(paintDeferred&&!loaded&&streamWorkDue(prefetch,t-lastWork,ahead)){
    // Finish a pending chunk before starting another. Even under sustained
    // slow frames schedule work before the deadline, rather than starving
    // all prefetch until the boundary itself.
    const pending=ordered.find(c=>!c.visualReady&&(within(c)||approaching.some(p=>c.key===p.x+","+p.z)));
    if(pending){finishChunkVisual(pending);lastWork=t;stats.optionalPaints++;}
    else if(chunks.size<16){
      const next=approaching.find(p=>!chunks.has(p.x+","+p.z));
      if(next&&(terrainAvailability(next.x,next.z)!=="pending"||ahead<.8)){
        createChunk(next.x,next.z,true);lastWork=t;stats.speculativeLoads++;
      }
    }
  }
  for (const chunk of chunks.values()) {
    if(chunk.visualReady===false)continue;
    if (chunk.dirty) rebuildChunk(chunk);
    const show=visible(chunk);
    chunk.batch?.mesh.setEnabled(show && chunk.batch.count > 0);
    chunk.land?.setEnabled(show);
    plantVisibility(chunk,show);
    chunk.water?.setEnabled(show);
  }
}

// Столкновения
