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
