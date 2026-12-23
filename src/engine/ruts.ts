const maxDepth=.42;
const maxCells=45000;
export const ruts=new Map<string,number>();
export const rutKey=(x:number,z:number)=>x+","+z;
export function rutAt(x:number,z:number) {
  if(!ruts.size)return 0;
  const i=Math.floor(x),j=Math.floor(z),u=x-i,v=z-j;
  const get=(a:number,b:number)=>ruts.get(rutKey(a,b))??0;
  // groundCorner always requests an integer rut vertex. Avoid computing
  // three neighboring keys with zero weights in every terrain query.
  if(u===0&&v===0)return get(i,j);
  if(u===0)return (1-v)*get(i,j)+v*get(i,j+1);
  if(v===0)return (1-u)*get(i,j)+u*get(i+1,j);
  return (1-v)*((1-u)*get(i,j)+u*get(i+1,j))+
    v*((1-u)*get(i,j+1)+u*get(i+1,j+1));
}
export function pressRut(x:number,z:number,pressure:number) {
  const i=Math.round(x),j=Math.round(z),key=rutKey(i,j);
  const from=ruts.get(key)??0;
  const to=Math.min(maxDepth,from+Math.max(0,pressure)*(1-from/maxDepth*.68));
  if(to<.002||to===from)return undefined;
  ruts.set(key,to);
  // Keep the most recent active wheel tracks when somebody has driven a
  // very long way across wet ground. Excavations etc. are a separate layer.
  if(ruts.size>maxCells)ruts.delete(ruts.keys().next().value!);
  return {x:i,z:j,delta:to-from};
}

/** Bilinear contact footprint on the existing height grid; no snapped tire edge. */
export function rutFootprint(x:number,z:number,pressure:number) {
  const i=Math.floor(x),j=Math.floor(z),u=x-i,v=z-j;
  return [
    {x:i,z:j,pressure:pressure*(1-u)*(1-v)},
    {x:i+1,z:j,pressure:pressure*u*(1-v)},
    {x:i,z:j+1,pressure:pressure*(1-u)*v},
    {x:i+1,z:j+1,pressure:pressure*u*v},
  ].filter(p=>p.pressure>0);
}
