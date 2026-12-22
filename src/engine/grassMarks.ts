export type GrassMark = "flat"|"ash";
const flatKey=(k:string)=>"grass-flat:"+k;
const ashKey=(k:string)=>"grass-ash:"+k;
export function grassMark(marks:ReadonlySet<string>,key:string):GrassMark|undefined{
  return marks.has(ashKey(key))?"ash":marks.has(flatKey(key))?"flat":undefined;
}
export function markGrass(marks:Set<string>,key:string,mark:GrassMark){
  const current=grassMark(marks,key);
  if(current==="ash"||current===mark)return false;
  if(mark==="ash")marks.delete(flatKey(key));
  marks.add(mark==="ash"?ashKey(key):flatKey(key));return true;
}

// At a one-metre terrain vertex, average the four incident vegetation
// cells. Full burn scars have a uniform semantic mask; only the outer edge
// feathers. Neighboring chunks use the identical world-coordinate mask.
export function ashCoverage(marks:ReadonlySet<string>,x:number,z:number){
  let amount=0;
  for(const dx of [-1,0])for(const dz of [-1,0])
    if(grassMark(marks,(Math.floor(x)+dx)+","+(Math.floor(z)+dz))==="ash")amount+=.25;
  return amount;
}

const nonBurningSurface=new Set(["asphalt","sidewalk","crossing","parkPath","plaza","promenade"]);
export function ashSurfaceAllowed(road:boolean,foundation:boolean,shoreDistance:number,campPath?:boolean,surface?:string){
  return !road&&!foundation&&shoreDistance>=.35&&!campPath&&!nonBurningSurface.has(surface??"");
}
