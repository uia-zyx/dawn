/** A rebuild-local sampler: adjacent cards share most lattice corners.
 * The caller supplies real modified corner heights, including ruts and a
 * deterministic fallback outside the loaded collision chunks. */
export function vegetationGroundSampler(corner:(x:number,z:number)=>number,groove:(x:number,z:number)=>number,chunk?:{x0:number;z0:number}){
 // A natural card can cross the chunk boundary by about a metre. Keep the
 // common path numeric and allocation-free; the map only handles callers
 // without chunk bounds or the unusual large-card overhang.
 const side=37,ox=(chunk?.x0??0)-2,oz=(chunk?.z0??0)-2;
 const local=chunk?new Float64Array(side*side).fill(NaN):undefined;
 const corners=new Map<string,number>();
 const at=(x:number,z:number)=>{
  const i=x-ox,j=z-oz;
  if(local&&i>=0&&i<side&&j>=0&&j<side){const k=i*side+j;let h=local[k];if(Number.isNaN(h))local[k]=h=corner(x,z);return h;}
  const key=x+','+z;let h=corners.get(key);if(h===undefined){h=corner(x,z);corners.set(key,h);}return h;
 };
 return (x:number,z:number)=>{
  const a=Math.floor(x),b=Math.floor(z),u=x-a,v=z-b;
  let h:number;
  if(u===0){const nw=at(a,b);h=v===0?nw:nw+v*(at(a,b+1)-nw);}
  else if(v===0){const nw=at(a,b);h=nw+u*(at(a+1,b)-nw);}
  else if(u+v<=1){const nw=at(a,b);h=nw+u*(at(a+1,b)-nw)+v*(at(a,b+1)-nw);}
  else {const se=at(a+1,b+1);h=se+(1-u)*(at(a,b+1)-se)+(1-v)*(at(a+1,b)-se);}
  return h-groove(x,z)-.025; // terrain mesh's existing visual offset
 };
}
type GroundCard={x:number;z:number;width:number;height:number;rotation:number;tilt:number;drape?:number};
type Vec=[number,number,number];
const corners=[[-1,-1],[1,-1],[1,1],[-1,1]] as const;
const cross=(p:Vec,q:Vec,r:Vec):Vec=>{
 const ux=q[0]-p[0],uy=q[1]-p[1],uz=q[2]-p[2],vx=r[0]-p[0],vy=r[1]-p[1],vz=r[2]-p[2];
 return [uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx];
};
/** Draped turf/leaf cards keep their original UVs, winding, triangle count
 * and horizontal footprint. Their corners track the real ground rather
 * than intersecting a horizontal plane across a hillside. */
export function drapeGroundCard(p:GroundCard,heightAt:(x:number,z:number)=>number){
 const a=Math.sin(p.rotation),b=Math.cos(p.rotation),u=p.width*.5,v=p.height*.5;
 const along=Math.cos(p.tilt)*v,raise=Math.sin(p.tilt)*v*.35;
 const vertices:Vec[]=[];
 for(const [sx,sy] of corners){
  const x=p.x+sx*u*b-sy*along*a,z=p.z+sx*u*a+sy*along*b;
  const offset=Math.max(.018,Math.min(.109,(p.drape??.065)+sy*raise));
  vertices.push([x,heightAt(x,z)+offset,z]);
 }
 const [a0,b0,c0,d0]=vertices;
 // Average both triangles' geometric normals, oriented upwards. The
 // card still uses an alpha-tested foliage material, not terrain shading.
 const n1=cross(a0,b0,c0),n2=cross(a0,c0,d0);
 const x=n1[0]+n2[0],y=n1[1]+n2[1],z=n1[2]+n2[2],sign=y<0?-1:1,l=Math.hypot(x,y,z)||1;
 return {vertices,normal:{x:sign*x/l,y:sign*y/l,z:sign*z/l}};
}

/** Root margin follows the atlas's transparent edge, not the card centre.
 * The two vertical sides are translated by their terrain contact so the
 * exposed blade length, taper and wind weights remain exactly unchanged.
 * A small bounded midpoint bias avoids a visible root bridge over a hollow
 * within a single card without adding a middle vertex to Low quality. */
export function standingRootOffsets(p:GroundCard&{y:number;tile:number},heightAt:(x:number,z:number)=>number):readonly [number,number]{
 const a=Math.sin(p.rotation),b=Math.cos(p.rotation),u=p.width*.5,v=p.height*.5;
 const along=Math.cos(p.tilt)*v,base=p.y-Math.sin(p.tilt)*v;
 const x=p.x+along*a,z=p.z-along*b;
 const left=heightAt(x-u*b,z-u*a),right=heightAt(x+u*b,z+u*a),middle=heightAt(x,z);
 // The flower stems start farther from the atlas edge than grass/wheat.
 const margin=Math.max(.012,Math.min(.10,p.height*(p.tile===8?.10:.045)));
 const bias=Math.max(0,Math.min(.055,(left+right)*.5-middle-margin-.018));
 return [left-base-margin-bias,right-base-margin-bias];
}
