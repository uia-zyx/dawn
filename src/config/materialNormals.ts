/** Seamless height and tangent-space normal maps. All channels are linear,
 * never sRGB. Z is the outward normal; A retains the original bump height.
 * The maps are small, generated once and shared by every world/chunk batch. */
export const normalMapSize=128;
export const materialNormalLayers=["stone","asphalt","concrete","soil","turf","wood","brick","fabric","metal"] as const;
export type MaterialNormalLayer=typeof materialNormalLayers[number];
const TAU=Math.PI*2;
const wrap=(v:number,n:number)=>((v%n)+n)%n;
const sat=(v:number)=>Math.max(0,Math.min(1,v));
const sm=(v:number)=>{const a=sat(v);return a*a*(3-2*a);};
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
function hash(x:number,y:number,lane:number) {
  let n=Math.imul(x+769,0x45d9f3b)^Math.imul(y+1783,0x27d4eb2d)^Math.imul(lane+17,0x119de1f3);
  n=Math.imul(n^(n>>>16),0x45d9f3b);n=Math.imul(n^(n>>>16),0x45d9f3b);
  return ((n^(n>>>16))>>>0)/4294967295;
}
function noise(u:number,v:number,n:number,lane:number){
  const x=u*n,y=v*n,i=Math.floor(x),j=Math.floor(y),a=sm(x-i),b=sm(y-j);
  const x0=wrap(i,n),x1=wrap(i+1,n),y0=wrap(j,n),y1=wrap(j+1,n);
  return mix(mix(hash(x0,y0,lane),hash(x1,y0,lane),a),mix(hash(x0,y1,lane),hash(x1,y1,lane),a),b);
}
/** Periodic irregular clods. A jittered cellular field gives each clump
 * a rounded top and a narrow crevice, instead of television-like noise. */
export function soilClods(u:number,v:number,count=13){
  const x=u*count,y=v*count,i=Math.floor(x),j=Math.floor(y);
  let nearest=9,second=9,shape=0;
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
    const a=wrap(i+dx,count),b=wrap(j+dy,count);
    const px=i+dx+.20+.60*hash(a,b,165),py=j+dy+.20+.60*hash(a,b,166);
    const stretch=.78+.44*hash(a,b,167);
    const d=Math.hypot((x-px)*stretch,(y-py)/stretch);
    if(d<nearest){second=nearest;nearest=d;shape=hash(a,b,168);}else if(d<second)second=d;
  }
  const ridge=sm((second-nearest)/.31);
  const cap=sm(1-nearest/.82);
  return {cap:cap*.69+ridge*.31,shape,crevice:1-ridge};
}
export function materialHeight(layer:MaterialNormalLayer,u:number,v:number) {
  const d=(noise(u,v,7,3)-.5)*.09,e=(noise(u,v,9,7)-.5)*.09;
  const x=u+d,y=v+e;
  const a=noise(x,y,9,11),b=noise(x,y,23,12),c=noise(x,y,51,13),f=noise(u,v,83,14);
  switch(layer){
    // Relief morphology differs, rather than one noise map tinting all surfaces.
    case "stone":return sat(.12+a*.40+b*.28+c*.17+f*.08-.10*sm((.21-b)/.21));
    case "asphalt":return sat(.23+a*.12+b*.08+c*.36+f*.21+.10*sm((c-.67)/.33));
    case "concrete":return sat(.31+a*.19+b*.11+f*.07-.34*sm((.26-c)/.26));
    case "soil":{
      // Broad, uneven earth aggregates contain small sharp hollows and
      // scattered grit. The pits are isolated cups, not a tiled crack grid.
      const clod=soilClods(x,y,10),gravel=soilClods(x+.37,y-.21,24);
      const holes=soilClods(x+.59,y-.43,17);
      const stone=sm((gravel.shape-.63)/.32)*gravel.cap;
      const hollow=sm((holes.cap-.48)/.49)*sm((.84-holes.shape)/.26);
      const terrain=sm((a-.08)/.88);
      return sat(.20+clod.cap*(.26+.26*terrain)+clod.shape*.13+a*.14+b*.08
        +stone*.21+c*.065+f*.035-hollow*.35-clod.crevice*.095);
    }
    case "turf":{
      const tufts=soilClods(x,y,18);
      // Organic clusters and narrow folded blade ridges; no regular grid or
      // directional painted shadow. Height and normals share this profile.
      const blades=soilClods(x+.41,y-.23,29);
      const blade=sm((blades.cap-.22)/.64)*(.63+.37*blades.shape);
      return sat(.13+tufts.cap*.30+tufts.shape*.075+blade*.24+a*.12+b*.07+c*.05+f*.035);
    }
    case "wood":return sat(.45+.16*Math.sin(TAU*(u*19+noise(u,v,7,41)*1.6))+
      .11*Math.sin(TAU*(u*43+noise(u,v,9,42)*.8))+.09*(b-.5)+.07*(f-.5));
    // Fine, aged brick face only; actual masonry joints are drawn as geometry.
    case "brick":return sat(.24+a*.24+b*.28+c*.18+f*.08);
    case "fabric":return sat(.48+.13*Math.cos(TAU*u*31)*Math.cos(TAU*v*29)+.12*(b-.5));
    case "metal":return sat(.48+.025*Math.sin(TAU*(u*21+v*3))+.055*(c-.5));
  }
}
const scales:Record<MaterialNormalLayer,number>={stone:.018,asphalt:.012,concrete:.012,soil:.040,turf:.025,wood:.009,brick:.015,fabric:.006,metal:.004};
export function buildMaterialNormalAtlas(size=normalMapSize) {
  const area=size*size,out=new Uint8Array(area*4*materialNormalLayers.length);
  for(let layer=0;layer<materialNormalLayers.length;layer++){
    const name=materialNormalLayers[layer],heights=new Float32Array(area);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++)heights[y*size+x]=materialHeight(name,(x+.5)/size,(y+.5)/size);
    const get=(x:number,y:number)=>heights[wrap(y,size)*size+wrap(x,size)];
    const strength=scales[name]*size*.5;
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const dx=(get(x+1,y)-get(x-1,y))*strength,dy=(get(x,y+1)-get(x,y-1))*strength;
      const n=1/Math.hypot(dx,dy,1),p=(layer*area+y*size+x)*4;
      out[p]=Math.round((-dx*n*.5+.5)*255);out[p+1]=Math.round((-dy*n*.5+.5)*255);
      // Reconstruct Z from the quantized tangent axes, preventing 8-bit
      // rounding from shortening/lengthening the normal independently.
      const qx=2*out[p]/255-1,qy=2*out[p+1]/255-1;
      const nz=Math.sqrt(Math.max(0,1-qx*qx-qy*qy));
      out[p+2]=Math.round((nz*.5+.5)*255);out[p+3]=Math.round(heights[y*size+x]*255);
    }
  }
  return out;
}
