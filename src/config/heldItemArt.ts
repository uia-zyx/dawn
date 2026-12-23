import type {SurfaceFamily} from "./pbrSurfaces";

/** Abstract, stylized inventory silhouettes; these are cosmetic voxel
 * shapes in character-local game coordinates, never mechanical models. */
export type HeldArtPart={x:number;y:number;z:number;w:number;h:number;d:number;color:number;surface:SurfaceFamily;accent?:boolean;pitch?:number;roll?:number};
const colors=[0x414951,0x697758,0x9d6943,0x806658,0xc59850,0x65594b];
const cache=new Map<number,readonly HeldArtPart[]>();
export function heldItemArt(index:number,detail:boolean):readonly HeldArtPart[]{
  const i=Math.max(0,Math.min(5,index|0)),key=i*2+Number(detail);
  const old=cache.get(key);if(old)return old;
  const parts:HeldArtPart[]=[];
  const base=colors[i],dark=0x303436,edge=0xa69b7e;
  const add=(x:number,y:number,z:number,w:number,h:number,d:number,color:number,surface:SurfaceFamily,accent=false,pitch=0,roll=0)=>{
    if(!accent||detail)parts.push({x,y,z,w,h,d,color,surface,accent,pitch,roll});
  };
  if(i===4){
    // Wide ribbon-like fantasy arc, visually distinct from the blocky items.
    add(0,0,.16,.13,.16,.19,base,"wood");
    for(const s of [-1,1]){
      add(s*.17,.025,.18,.27,.078,.115,base,"wood",false,0,s*.10);
      add(s*.36,.025,.12,.17,.065,.09,edge,"wood",false,0,-s*.13);
      add(s*.45,.025,.035,.092,.075,.09,dark,"fabric");
      add(s*.18,.072,.18,.19,.035,.066,edge,"wood",true);
    }
    add(0,-.071,.12,.095,.15,.13,0x4b4339,"fabric");
  }else if(i===5){
    add(0,0,.28,.18,.18,.71,base,"wood");
    add(0,.034,.54,.73,.11,.15,0x67624e,"wood");
    for(const s of [-1,1]){
      add(s*.31,.078,.48,.19,.087,.11,dark,"fabric");
      add(s*.19,.095,.53,.17,.045,.09,edge,"paintedMetal",true);
    }
    add(0,-.095,-.08,.105,.17,.14,dark,"fabric");
    add(0,.111,.15,.16,.045,.26,edge,"paintedMetal",true);
  }else{
    // Six game categories share one animation mount. The shapes and broad
    // colour blocks are intentionally icon-like, with no functioning internals.
    const short=i===0,w=short?.18:i===2?.22:.19,length=short?.41:i===3?.85:.78;
    add(0,0,length*.25,w,.18,length,base,i===2||i===3?"wood":"paintedMetal");
    add(0,-.112,-.05,.125,.19,.15,dark,"fabric");
    add(0,.014,length*.62,w*.81,.116,length*.38,dark,"paintedMetal");
    add(0,.096,length*.19,w*.78,.025,length*.72,edge,"paintedMetal",true);
    for(const s of [-1,1]) add(s*w*.49,.02,length*.28,.027,.093,length*.49,
      i===1?0x9f9e72:i===0?0x798590:0x9f8363,"paintedMetal",true);
    if(!short){
      add(0,-.035,-.27,.20,.21,.23,base,"wood");
      add(0,-.04,-.385,.18,.16,.07,dark,"rubber");
      if(i===1)add(0,-.14,.095,.145,.16,.21,0x414941,"paintedMetal");
      if(i===2)add(0,-.054,.30,.23,.12,.35,0x9e7856,"wood");
      if(i===3)add(0,.137,.16,.13,.11,.27,dark,"paintedMetal");
    }
    if(i===0)add(0,.105,.02,.062,.047,.07,dark,"paintedMetal",true);
  }
  cache.set(key,parts);
  return parts;
}
/** Cosmetic transform matching the familiar hand animation. */
export function heldPartPosition(part:Pick<HeldArtPart,"x"|"y"|"z">,grip:{x:number;y:number;z:number},pitch:number){
  const c=Math.cos(pitch),s=Math.sin(pitch);
  return {x:grip.x+part.x,y:grip.y+part.y*c-part.z*s,z:grip.z+part.y*s+part.z*c};
}
