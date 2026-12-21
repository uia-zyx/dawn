import { world as w } from "../engine/state";
import { atBuilding, ruinKey, type Site } from "../engine/region";
import { destroyed, generatedCars } from "../engine/world";
import { sample, seedKey } from "../engine/scenery";
import { notify } from "./hud";
import { save } from "./save";

export const bunkerTypes = ["occupied","infested","abandoned"] as const;
export type BunkerType = typeof bunkerTypes[number];
export function localBunkerType(site:Pick<Site,"x"|"z">, seed:string):BunkerType {
  return bunkerTypes[Math.floor(sample(seedKey(seed),site.x,site.z,471)*bunkerTypes.length)];
}
export function approachBunker() {
  if(w.floor!==1 || w.lift || w.player.car) return;
  const site=atBuilding(w.player);
  if(!site||site.kind!==3||destroyed.has(ruinKey(site))) return;
  const token="bunker:"+site.x+":"+site.z;
  if(generatedCars.has(token)) return;
  generatedCars.add(token);
  const type=localBunkerType(site,w.seed);
  if(type==="occupied") {
    const seed=seedKey(w.seed);
    for(let i=0;i<2;i++) {
      let id=100 + Math.floor(sample(seed,site.x,site.z,555+i)*4_000_000_000);
      while(w.people.some(s=>s.id===id)) id++;
      w.people.push({id,bunker:true,x:site.x+(i?3:-3),z:site.z,angle:0,hp:100,step:0,
        hostile:false,follow:false,cooldown:0});
    }
    notify("Бункер обитаем · здесь есть люди");
  } else if(type==="infested") {
    for(let i=0;i<3;i++) w.zombies.push({
      x:site.x+(i-1)*2.8,z:site.z-2.8,type:"normal",hp:55,speed:1.55+i*.23,
      radius:.4,angle:0,attack:.55,step:i,flash:0,kx:0,kz:0,dead:false,
    });
    notify("Из бункера доносятся шаги заражённых");
  } else notify("ЗАБРОШЕННЫЙ БУНКЕР");
  save();
}
