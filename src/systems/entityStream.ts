import {EntityArchive} from "../engine/entityArchive";
import {world as w} from "../engine/state";
import type {Car,Point,Survivor} from "../engine/types";
import {actorStart} from "../engine/episodeLayout";

export const parkedCars=new EntityArchive<Car>();
export const parkedPeople=new EntityArchive<Survivor>();
const ids=new Set<number>();
let observed=0;
let cx=NaN,cz=NaN,next=0;
const pinnedPerson=(s:Survivor)=>s.id<=20||s.id>=actorStart&&s.id<actorStart+1000;
const pinnedCar=(c:Car)=>c===w.player.car||"episodeRole" in c&&!!c.episodeRole;
const near=(v:Point)=>Math.abs(w.player.x-v.x)<=90&&Math.abs(w.player.z-v.z)<=90;

export function resetEntityStream(){
  parkedCars.clear();parkedPeople.clear();ids.clear();
  observed=0;cx=cz=NaN;next=0;
}
function observePeople(){
  if(w.people.length<observed)observed=0;
  for(let i=observed;i<w.people.length;i++)ids.add(w.people[i].id);
  observed=w.people.length;
}
export function residentKnown(id:number){
  observePeople();return ids.has(id)||w.people.some(s=>s.id===id);
}

/** Archive/restore hysteresis keeps collision, AI, lighting and rendering bounded to a neighborhood. */
export function streamEntities(force=false){
  const x=Math.floor(w.player.x/12),z=Math.floor(w.player.z/12);
  if(!force&&cx===x&&cz===z&&w.elapsed<next)return;
  cx=x;cz=z;next=w.elapsed+.75;
  observePeople();
  let i=0;
  for(const car of w.cars){
    if(near(car)||pinnedCar(car))w.cars[i++]=car;
    else parkedCars.archive(car);
  }
  w.cars.length=i;
  w.cars.push(...parkedCars.takeNear(w.player,72));
  i=0;
  for(const person of w.people){
    if(near(person)||pinnedPerson(person))w.people[i++]=person;
    else {
      person.path=undefined;
      person.nextPath=0;
      parkedPeople.archive(person);
    }
  }
  w.people.length=i;
  w.people.push(...parkedPeople.takeNear(w.player,72));
  observed=w.people.length;
}
export function* allCars(){yield* w.cars;yield* parkedCars.values();}
export function* allPeople(){yield* w.people;yield* parkedPeople.values();}
export const entityStreamStats=()=>({
  cars:w.cars.length,people:w.people.length,
  parkedCars:parkedCars.size,parkedPeople:parkedPeople.size,
  carCells:parkedCars.cells,peopleCells:parkedPeople.cells,
});
