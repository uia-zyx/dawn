import type {SurfaceFamily} from "./pbrSurfaces";
export type WardPart={x:number;y:number;z:number;w:number;h:number;d:number;color:number;surface:SurfaceFamily};
type WardFixture={type:"storyIV"|"storyWardCabinet"|"storyMedicalTrolley"|"storyMedicalBoard";x:number;z:number;w:number;d:number;h:number;color:number};
export const medicalFixtures:readonly WardFixture[]=[
  {type:"storyIV",x:-16.5,z:-12.25,w:.48,d:.48,h:2.05,color:0x9ca8a3},
  {type:"storyIV",x:-11.8,z:-12.5,w:.48,d:.48,h:2.05,color:0x9ca8a3},
  {type:"storyWardCabinet",x:-19.1,z:-13.65,w:1.55,d:.60,h:1.78,color:0x8c9995},
  {type:"storyMedicalTrolley",x:-8.5,z:-13.2,w:.92,d:.69,h:1.15,color:0xa8b1a7},
  {type:"storyMedicalBoard",x:-14,z:-14.75,w:1.75,d:.16,h:2.28,color:0xd9d8bb},
];
const parts=()=>{
  const output:WardPart[]=[];
  const put=(x:number,y:number,z:number,w:number,h:number,d:number,color:number,surface:SurfaceFamily)=>
    output.push({x,y,z,w,h,d,color,surface});
  return {output,put};
};
export function medicalBed(w:number,d:number,color:number) {
  const {output,put}=parts();
  const metal=0x5c6e6c, fabric=color;
  put(0,.50,0,w,.14,d,metal,"paintedMetal");
  for(const a of [-1,1])for(const b of [-1,1]){
    put(a*w*.41,.26,b*d*.39,.105,.52,.11,metal,"metal");
    put(a*w*.41,.065,b*d*.39,.17,.13,.17,0x353c3b,"rubber");
  }
  put(0,.68,0,w*.94,.22,d*.93,0xc3c7b1,"fabric");
  put(0,.828,-d*.30,w*.70,.14,d*.23,0xd4ddca,"fabric");
  put(0,.845,d*.13,w*.91,.15,d*.64,fabric,"fabric");
  for(const a of [-1,1]) {
    put(a*w*.43,.787,d*.13,.09,.19,d*.64,fabric,"fabric");
    put(a*w*.42,.73,-d*.48,.065,.51,.07,metal,"metal");
  }
  put(0,.985,-d*.48,w*.91,.09,.065,metal,"metal");
  put(0,.47,d*.48,w*.91,.075,.075,metal,"metal");
  // Raised stitches, not coplanar sheets (avoids the visible flickering).
  for(const a of [-1,1])put(a*w*.35,.929,d*.13,.022,.012,d*.56,0xc1cab1,"fabric");
  return output;
}
export function equipmentParts(type:WardFixture["type"],w:number,d:number,color:number) {
  const {output,put}=parts();
  const metal=0x747f7c;
  if(type==="storyIV"){
    put(0,.10,0,w,.09,.09,metal,"metal");put(0,.10,0,.09,.09,d,metal,"metal");
    put(0,1.05,0,.065,2.1,.065,metal,"metal");
    put(-.12,2.08,0,.30,.065,.055,metal,"metal");
    put(-.20,1.90,0,.17,.27,.11,0xd7e9c3,"plastic");
    put(-.20,1.71,0,.045,.08,.04,0xc0c7b2,"plastic");
    put(-.20,1.44,0,.025,.5,.025,0xd6d2b0,"plastic");
  } else if(type==="storyWardCabinet"){
    put(0,.89,0,w,1.73,d,color,"paintedMetal");
    for(const a of [-1,1]){
      put(a*w*.241,.93,d*.51,w*.455,1.48,.055,0xaab4a8,"paintedMetal");
      put(a*.095,.90,d*.56,.045,.25,.055,metal,"metal");
      put(a*w*.23,1.53,d*.55,w*.32,.24,.055,0x6a8b86,"glass");
    }
    put(0,1.80,0,w+.08,.08,d+.08,0xcfd4bd,"paintedMetal");
  } else if(type==="storyMedicalTrolley"){
    for(const a of [-1,1])for(const b of [-1,1]){
      put(a*w*.39,.52,b*d*.38,.075,.93,.075,metal,"metal");
      put(a*w*.39,.085,b*d*.38,.12,.17,.12,0x49514d,"rubber");
    }
    for(const y of [.34,.87])put(0,y,0,w,.095,d,color,"metal");
    put(-.21,1,0,.18,.22,.21,0xcfd9bd,"plastic");
    put(.15,.96,.04,.30,.095,.24,0xe5e4d3,"fabric");
    put(.30,.97,-.20,.13,.12,.10,0x97644c,"plastic");
  } else {
    put(0,2.12,.03,w,.58,.055,color,"paintedMetal");
    put(0,2.12,.068,.12,.40,.02,0xa34739,"paintedMetal");
    put(0,2.12,.082,.39,.12,.02,0xa34739,"paintedMetal");
  }
  return output;
}

const tentBounds=[[-14,-9,6.8,6.2],[12,-10,5.8,6.8],[-15,10,6.3,5.3],[15,10,6.8,5.3],[0,-14,4.3,3.8]];
// Mown, worn crossing routes remain navigable; grass survives around the
// perimeter and in the protected gaps between tents, not in the wards.
export function campGroundDetail(x:number,z:number){
  const tent=tentBounds.some(([cx,cz,w,d])=>Math.abs(x-cx)<w+.8&&Math.abs(z-cz)<d+.8);
  const road=Math.abs(x)<4.0||Math.abs(z)<3.15;
  const edge=Math.max(Math.abs(x)/27,Math.abs(z)/25);
  const variation=.5+.5*Math.sin(x*.45+Math.sin(z*.58)*1.8)*Math.cos(z*.41);
  const grass=tent||road?0:Math.min(.84,Math.max(0,(edge-.65)*1.7+variation*.35-.12));
  return {grass,gravel:road&&!tent};
}
