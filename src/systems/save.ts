import { readPendingScene } from "../config/pendingScene";
import {tireTrackRecords,restoreTireTracks} from "../engine/tireTracks";
import { grassRecoveryRecords, restoreGrassRecovery } from "./grassAction";
import { allCars, allPeople, parkedCars, parkedPeople, streamEntities } from "./entityStream";
import { episodeMap } from "../engine/episodeLayout";
import { ruts } from "../engine/ruts";
import { parkedHorde, resting, restoreHorde } from "./persistence";
import { damage } from "../engine/world";
import { route } from "../config/route";
import { excavated, expedition } from "../engine/region";
import { commitJournal, journalEpoch, loadJournal, removeJournalChunks, type SaveChunk } from "./saveJournal";
import { del, get, set } from "idb-keyval";
import { parseSave, type Snapshot } from "../config/save";
import { weapons } from "../config/weapons";
import { destroyed, generatedCars, collected } from "../engine/world";
import { notify } from "../systems/hud";
import { world } from "../engine/state";
import { checkpointMark,checkpointMatches,type CheckpointMark } from "../config/checkpoints";
export const slot = "ds.save.2";
export const checkpointSlot="ds.checkpoint.1";
type Checkpoint=CheckpointMark&{version:1;seed:string;rev:number;core:string};
let checkpoint:Checkpoint|undefined;
export function lastCheckpoint(seed:string|null=world.seed){return checkpoint&&(seed===null||checkpoint.seed===seed)?checkpoint:undefined;}
function readCheckpoint(value:unknown){
  if(!value||typeof value!=="object")return;
  const c=value as Checkpoint;
  if(c.version!==1||typeof c.seed!=="string"||!Number.isSafeInteger(c.rev)||
      typeof c.core!=="string"||c.core.length>48000000)return;
  try{
    const snapshot=parseSave(JSON.parse(c.core));
    const mark=checkpointMark(snapshot);
    if(snapshot.seed!==c.seed||snapshot.player.hp<=0||mark.key!==c.key||mark.rank!==c.rank)return;
    return {...c,...mark};
  }catch{return;}
}

let hasLocal=true, localRev=0, durableRev=0, lastWritten=0, epoch:string|undefined;
let saving=Promise.resolve(), committedEpoch:string|undefined,pendingEpoch:string|undefined;
const pendingChunks=new Map<string,SaveChunk>();
export const flushSaveQueue=()=>saving;
export function clearCheckpoint(){
  checkpoint=undefined;
  try{localStorage.removeItem(checkpointSlot);}catch{}
  saving=saving.then(()=>del(checkpointSlot)).catch(()=>{});
}
function captureCheckpoint(mark:CheckpointMark,core:string,rev:number){
  const c:Checkpoint={...mark,version:1,seed:world.seed,rev,core};
  checkpoint=c;
  // Small worlds can recover even with blocked IndexedDB. Large snapshots
  // are atomically persisted by IndexedDB without sharing mutable journal buckets.
  let local=false;
  try{if(core.length<1000000){localStorage.setItem(checkpointSlot,JSON.stringify(c));local=true;}}catch{}
  saving=saving.then(()=>set(checkpointSlot,c)).catch(()=>{
    if(!local)notify("Контрольная точка сохранена только в текущем сеансе.");
  });
}
async function recoverCheckpoint(){
  let local:Checkpoint|undefined,durable:Checkpoint|undefined;
  try{local=readCheckpoint(JSON.parse(localStorage.getItem(checkpointSlot)||"null"));}catch{}
  try{durable=readCheckpoint(await get(checkpointSlot));}catch{}
  const mark=saved&&checkpointMark(saved);
  // Never transplant checkpoint history from a different campaign or a
  // future chapter into the selected ordinary save.
  checkpoint=[local,durable].filter((c):c is Checkpoint=>!!c&&(!saved||!!mark&&checkpointMatches(c,saved.seed,mark)))
    .sort((a,b)=>b.rev-a.rev)[0];
}
export async function restoreCheckpoint(seed=world.seed){
  const c=lastCheckpoint(seed);
  if(!c)return false;
  try{
    await saving;
    const raw=JSON.parse(c.core);
    parseSave(raw);
    const rev=nextRev(),text=JSON.stringify({...raw,savedRevision:rev});
    let local=false,durable=false;
    try{localStorage.setItem(slot,text);local=true;}catch{}
    try{await set(slot,{rev,core:text});durable=true;}catch{}
    if(!local&&!durable)throw Error();
    if(durable&&committedEpoch)await removeJournalChunks(committedEpoch).catch(()=>{});
    // Resume exactly from the selected snapshot, with the normal reload
    // entry point rebuilding terrain and all entity archives.
    try{sessionStorage.setItem("ds.resumeCheckpoint","true");}catch{}
    location.reload();
    return true;
  }catch{
    alert("Не удалось восстановить контрольную точку. Обычное сохранение не удалено.");
    return false;
  }
}
export const saveStats={hotChars:0,parked:0,dirtyCells:0,buildMs:0,journal:false};
const nextRev=()=>lastWritten=Math.max(Date.now(),lastWritten+1,localRev+1,durableRev+1,(checkpoint?.rev??0)+1);
const pack=(z:import("../engine/types").Zombie)=>[
  Math.round(z.x*100)/100,Math.round(z.z*100)/100,Number(z.angle.toFixed(3)),z.hp,
  Number(z.step.toFixed(2)),z.type,Number(z.speed.toFixed(3)),z.radius,z.attack,z.dead,
  z.fallenAt===undefined?null:Number(z.fallenAt.toFixed(2)),!!z.settled,z.appearanceSeed??null,
];
export let saved: Snapshot | null = null;
try {
  const raw = localStorage.getItem(slot);
  const legacy = raw ? null : localStorage.getItem("ds.save.1");
  if (raw || legacy) {
    const data = JSON.parse(raw || legacy!);
    saved=parseSave(data,!!legacy);
    localRev=Number.isSafeInteger(data.savedRevision)?data.savedRevision:0;
  }
  world.muted = localStorage.getItem("ds.mute") === "true";
  world.shadows = localStorage.getItem("ds.shadows") !== "false";
} catch {}
export function save(checkpointOnly=false) {
  if (world.player.hp <= 0 || world.survival) return;
  try {
    const start=performance.now(),rev=nextRev();
    const parked=parkedCars.size+parkedPeople.size+parkedHorde.size;
    if(!checkpointOnly&&parked>=480)epoch??=journalEpoch();
    const paged=!checkpointOnly&&!!epoch;
    const payload={
      savedRevision:rev,
      version: 2,
      layout: 4,
      flashlight: world.flashlight,
      floor: world.floor,
      lift: world.lift,
      spawnTime: world.spawnTime,
      waypoints: route.map(({ x, z }) => ({ x, z })),
      expeditionWaypoints: expedition.map(({stops})=>stops),
      cuts: [...excavated],
      groundWetness: world.groundWetness,
      tireTracks: tireTrackRecords(),
      ruts: [...ruts].map(([key,depth])=>[key,Number(depth.toFixed(3))]),
      seen: world.seen,
      discoveries:world.discoveries,
      cache: world.cache,
      rawWater: world.rawWater,
      fish: world.fish,
      fuelStock: world.fuelStock,
      fires: world.fires,
      vegetationClock:world.vegetationClock,
      grassRecovery:grassRecoveryRecords(),
      seed: world.seed,
      vitals: world.vitals,
      supplies: world.supplies,
      openDoors: [...world.openDoors],
      player: { ...world.player, car: world.cars.indexOf(world.player.car!) },
      cars: paged?world.cars:[...allCars()],
      choices: world.choices,
      episode: world.episode,
      officeMeters: world.episode && episodeMap?.office.meters,
      officeWaypoints: world.episode && episodeMap?.office.stops.map(({x,z})=>({x,z})),
      episodeWaypoints: world.episode && episodeMap?.goals.map(({x,z})=>({x,z})),
      journey: world.journey,
      ending: world.ending,
      pendingScene: world.pendingScene,
      weapons: weapons.map((w) => [w.ammo, w.reserve]),
      currentWeapon: world.currentWeapon,
      elapsed: world.elapsed,
      dayTime: world.dayTime,
      kills: world.kills,
      wave: world.wave,
      waveTime: world.waveTime,
      weatherIndex: world.front,
      weatherTime: world.weatherTime,
      generated: [...generatedCars],
      destroyed: [...destroyed],
      collected: [...collected],
      people: paged?world.people:[...allPeople()],
      pet: world.pet,
      zombies: world.zombies,
      restingPacked: paged?[]:Array.from(resting(),pack),
      damage: [...damage],
      drops: world.drops.filter((d) => !d.id),
    };
    const text=JSON.stringify(payload);
    const mark=checkpointMark(world);
    if(!checkpointMatches(checkpoint??{seed:"",rank:-1},world.seed,mark)||checkpoint?.key!==mark.key){
      const full=paged?JSON.stringify({...payload,cars:[...allCars()],people:[...allPeople()],restingPacked:Array.from(resting(),pack)}):text;
      captureCheckpoint(mark,full,rev);
    }
    if(checkpointOnly)return;
    if(!paged){
      try{
        localStorage.setItem(slot,text);
        localRev=rev;hasLocal=true;
      }catch{hasLocal=false;}
    }
    const chunks:SaveChunk[]=[];
    const carKeys=paged?parkedCars.dirty():[],peopleKeys=paged?parkedPeople.dirty():[],
      hordeKeys=paged?parkedHorde.dirty():[];
    if(paged){
      // Capture values while paused in this JS turn. Later simulation cannot
      // mutate the transaction payload behind its revision number.
      for(const k of carKeys)chunks.push([k,"cars",structuredClone(parkedCars.cell(k))]);
      for(const k of peopleKeys)chunks.push([k,"people",structuredClone(parkedPeople.cell(k))]);
      for(const k of hordeKeys)chunks.push([k,"restingPacked",parkedHorde.cell(k).map(pack)]);
      parkedCars.markClean();parkedPeople.markClean();parkedHorde.markClean();
    }
    Object.assign(saveStats,{hotChars:text.length,parked,dirtyCells:chunks.length,
      buildMs:performance.now()-start,journal:paged});
    const head={rev,epoch,core:text};
    saving=saving.then(async()=>{
      if(pendingEpoch!==head.epoch){pendingChunks.clear();pendingEpoch=head.epoch;}
      for(const row of chunks)pendingChunks.set(row[1]+":"+row[0],row);
      await commitJournal(slot,head,[...pendingChunks.values()]);
      pendingChunks.clear();
      durableRev=Math.max(durableRev,rev);
      const old=committedEpoch;
      committedEpoch=head.epoch;
      if(old&&old!==committedEpoch)await removeJournalChunks(old).catch(()=>{});
      if(paged)hasLocal=false;
    }).catch(()=>{
      parkedCars.retry(carKeys);parkedPeople.retry(peopleKeys);parkedHorde.retry(hordeKeys);
      if(paged||localRev<rev)notify("Не удалось записать новый сейв. Последнее сохранение не удалено.");
    });
  } catch {
    notify("Сохранение недоступно");
  }
}
export function restore(s: Snapshot) {
  world.flashlight=s.flashlight;
  world.people = [...s.people];
  world.pet = s.pet;
  world.front = s.weatherIndex;
  world.groundWetness=s.groundWetness ?? ([1,4].includes(s.weatherIndex)? .55:0);
  world.floor = s.floor;
  world.lift = s.lift;
  world.spawnTime = s.spawnTime;
  restoreTireTracks(s.tireTracks);
  ruts.clear();
  s.ruts.forEach(([key,depth])=>ruts.set(key,depth));
  s.cuts.forEach(([k, v]) => excavated.set(k, v));
  restoreHorde(s.restingPacked.length?s.restingPacked.map(([x,z,angle,hp,step,type,speed,radius,attack,dead,fallenAt,settled,appearanceSeed])=>({
    x,z,angle,hp,step,type,speed,radius,attack,dead,fallenAt:fallenAt??undefined,settled,appearanceSeed:appearanceSeed??undefined,kx:0,kz:0,flash:0,
  })):s.resting);
  world.journey=s.journey;
  world.episode=s.episode;
  world.pendingScene=readPendingScene(s.pendingScene,s);
  s.damage.forEach(([id, hp]) => damage.set(id, hp));
  world.seen = s.seen;
  world.discoveries=s.discoveries;
  world.cache = s.cache;
  world.rawWater = s.rawWater;
  world.fish = s.fish;
  world.fuelStock = s.fuelStock;
  world.fires = s.fires;
  world.openDoors = new Set(s.openDoors);
  world.vitals = s.vitals;
  world.supplies = s.supplies;
  world.seed = s.seed;
  world.cars = [...s.cars];
  world.player = {
    ...s.player,
    car: world.cars[s.player.car] || null,
    invincible: 2,
  };
  ({
    choices: world.choices,
    ending: world.ending,
    currentWeapon: world.currentWeapon,
    elapsed: world.elapsed,
    dayTime: world.dayTime,
    kills: world.kills,
    wave: world.wave,
    waveTime: world.waveTime,
    weatherIndex: world.weatherIndex,
    weatherTime: world.weatherTime,
    zombies: world.zombies,
    drops: world.drops,
  } = s);
  s.weapons.forEach(([a, r], i) => {
    weapons[i].ammo = a;
    weapons[i].reserve = r ?? Infinity;
  });
  s.generated.forEach((k) => generatedCars.add(k));
  s.destroyed.forEach((k) => destroyed.add(k));
  s.collected.forEach((k) => collected.add(k));
  restoreGrassRecovery(s.vegetationClock,s.grassRecovery);
  streamEntities(true);
}
export async function recover() {
  try {
    const durable=await loadJournal(slot,saved?localRev:-1);
    if(!durable){
      const head=await get<import("./saveJournal").JournalHead|string>(slot);
      if(typeof head==="object")committedEpoch=head.epoch;
      return;
    }
    saved=parseSave(durable.raw);
    durableRev=durable.rev;committedEpoch=durable.epoch;hasLocal=false;
  }catch{} finally {await recoverCheckpoint();}
}
export function resetSaveJournal(){epoch=undefined;}
export function discardGameSave(){
  try{localStorage.removeItem(slot);localStorage.removeItem("ds.save.1");}catch{}
  saving=saving.then(async()=>{
    await del(slot);
    if(committedEpoch)await removeJournalChunks(committedEpoch);
    committedEpoch=epoch=pendingEpoch=undefined;
    pendingChunks.clear();
  }).catch(()=>{});
}
export async function exportSave() {
  try {
    await saving;
    const durable=await loadJournal(slot).catch(()=>undefined);
    const text=durable&&(!hasLocal||durable.rev>localRev)?JSON.stringify(durable.raw):
      localStorage.getItem(slot)||JSON.stringify(saved);
    const link=document.createElement("a");
    link.href=URL.createObjectURL(new Blob([text],{type:"application/json"}));
    link.download="Dead-Signal.json";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  }catch{alert("Сохранение недоступно");}
}
export function importSave() {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json";
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    try {
      if(file.size>48000000)throw Error();
      const imported=parseSave(JSON.parse(await file.text()));
      await saving;
      const rev=nextRev(),text=JSON.stringify({...imported,savedRevision:rev});
      let local=false,durable=false;
      try{
        const old=localStorage.getItem(slot);
        if(old)try{localStorage.setItem(slot+".backup",old);}catch{}
        localStorage.setItem(slot,text);local=true;
      }catch{}
      try{
        await set(slot,{rev,core:text});durable=true;
        if(committedEpoch)await removeJournalChunks(committedEpoch).catch(()=>{});
      }catch{}
      if(!local&&!durable)throw Error();
      clearCheckpoint();
      await saving;
      location.reload();
    } catch {
      alert("Не удалось прочитать сохранение. Проверьте формат файла.");
    }
  };
  input.click();
}
