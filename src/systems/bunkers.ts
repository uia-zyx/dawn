import { residentKnown } from "./entityStream";
import { compoundDiscoveryKey } from "../engine/compoundPlan";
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
  if(!site||destroyed.has(ruinKey(site))) return;
  if(site.compound){
    const discover=compoundDiscoveryKey(site);
    // Outer bounds may be brushed while following a trail. Reveal the
    // compound only when the player crosses fully onto the grounds.
    if(Math.max(Math.abs(w.player.x-site.x),Math.abs(w.player.z-site.z))>site.radius-7)return;
    if(!generatedCars.has(discover)){
      generatedCars.add(discover);
      if(site.compound==="factory")notify("ОТКРЫТО · "+site.name);
      save();
    }
  }
  if(site.kind!==3)return;
  const token="bunker:"+site.x+":"+site.z;
  if(generatedCars.has(token)) return;
  generatedCars.add(token);
  const type=localBunkerType(site,w.seed);
  if(type==="occupied") {
    const seed=seedKey(w.seed);
    for(let i=0;i<(site.compound?5:2);i++) {
      let id=100 + Math.floor(sample(seed,site.x,site.z,555+i)*4_000_000_000);
      while(residentKnown(id)) id++;
      w.people.push({id,bunker:true,x:site.x+(site.compound?[-1.8,1.8,-13.5,17,-11.5][i]:i?3:-3),z:site.z+(site.compound?[9,-1,12,-3,-18][i]:0),angle:0,hp:100,step:0,
        hostile:false,follow:false,cooldown:0});
    }
    notify("Бункер обитаем · здесь есть люди");
  } else if(type==="infested") {
    for(let i=0;i<(site.compound?8:3);i++) w.zombies.push({
      x:site.x+(site.compound?[-1.5,1.5,1.1,-13.4,16,-14,16,13][i]:(i-1)*2.8),z:site.z+(site.compound?[19,7,-9,12,12,-3,-3,-18][i]:-2.8),type:"normal",hp:55,speed:1.55+i*.23,
      radius:.4,angle:0,attack:.55,step:i,flash:0,kx:0,kz:0,dead:false,
    });
    notify("Из бункера доносятся шаги заражённых");
  } else notify("ЗАБРОШЕННЫЙ БУНКЕР");
  save();
}
