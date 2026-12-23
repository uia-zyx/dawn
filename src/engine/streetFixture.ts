import {sample} from "./scenery";
import type {Prop} from "./types";

type Fixture = Pick<Prop,"type"|"x"|"z"|"height">;
type Lens = {dx:number;y:number;w:number;h:number;d:number;color:number;drop:number};
export function parkLampAge(seed:number,o:Fixture,quiet:boolean){
  return quiet?0:sample(seed,o.x,o.z,9942);
}
/** The lens is in fixture-local coordinates. Lighting uses the same geometry
 * and base elevation as the drawn housing, not the ground below its arm. */
export function streetLens(o:Fixture,seed:number,quiet:boolean):Lens|undefined{
  if(o.type==="parkLamp"){
    if(parkLampAge(seed,o,quiet)>=.81)return;
    return {dx:.62,y:o.height-.12,w:.37,h:.11,d:.21,color:quiet?0xd5c8a4:0x9a9581,drop:.07};
  }
  if(o.type==="lamp")return {dx:-1.6,y:4.55,w:.76,h:.11,d:.34,color:0xffd272,drop:.25};
  if(o.type==="lighthouse")return {dx:0,y:9,w:1.6,h:1.25,d:1.6,color:0xffcb58,drop:0};
}
export function streetEmitter(o:Fixture,seed:number,quiet:boolean,heightAt:(x:number,z:number)=>number){
  const lens=streetLens(o,seed,quiet);
  if(!lens)return;
  const y=lens.y-lens.drop;
  return {x:o.x+lens.dx,z:o.z,y,baseY:heightAt(o.x,o.z)};
}
