import {cameraHeight,cameraDepth} from "./cameraView";
/** Small orthographic line-of-sight window around the hero. All trunks,
 * ground cover and foliage behind the hero stay intact. */
export const canopyReveal={inner:1.04,outer:1.95,minFront:.28} as const;
const norm=Math.hypot(cameraHeight,cameraDepth);
const up=cameraHeight/norm,forward=cameraDepth/norm;
export const canopyFocus={x:0,y:0,z:0,active:false};
export const setCanopyFocus=(x:number,y:number,z:number,active:boolean)=>{canopyFocus.x=x;canopyFocus.y=y;canopyFocus.z=z;canopyFocus.active=active;};
export const isCrownCard=(grass:number,bend:number,ground:number,flags:number)=>grass<.5&&bend>.1&&ground<.5&&flags>.5;
export function canopyKeep(x:number,y:number,z:number,crown:boolean,active=true){
 if(!active||!crown||y*up+z*forward<=canopyReveal.minFront)return 1;
 const distance=Math.hypot(x,z*up-y*forward);
 const t=Math.max(0,Math.min(1,(distance-canopyReveal.inner)/(canopyReveal.outer-canopyReveal.inner)));
 return t*t*(3-2*t);
}
const bayer=(x:number,y:number)=>2*x+3*y-4*x*y;
export function canopyThreshold(x:number,y:number){
 x=Math.floor(x);y=Math.floor(y);
 const parity=(n:number)=>((n%2)+2)%2;
 return (4*bayer(parity(x),parity(y))+bayer(parity(Math.floor(x/2)),parity(Math.floor(y/2)))+.5)/16;
}
export const canopyRevealGLSL=`
  // DAWN_CANOPY_HERO_REVEAL: camera-only coverage, not material opacity.
  // Native shadow passes still see the ordinary alpha-tested leaf cards.
  if(dawnCanopyFocus.w>.5 && dawnSurfaceV.x<.5 && dawnSurfaceV.y>.1
     && dawnSurfaceV.z<.5 && dawnSurfaceV.w>.5){
    vec3 canopyDelta=vPositionW-dawnCanopyFocus.xyz;
    float canopyFront=canopyDelta.y*${up.toFixed(9)}+canopyDelta.z*${forward.toFixed(9)};
    if(canopyFront>${canopyReveal.minFront}){
      float canopyRadius=length(vec2(canopyDelta.x,canopyDelta.z*${up.toFixed(9)}-canopyDelta.y*${forward.toFixed(9)}));
      if(canopyRadius<${canopyReveal.outer}){
        float canopyKeep=smoothstep(${canopyReveal.inner},${canopyReveal.outer},canopyRadius);
        vec2 bp=mod(floor(gl_FragCoord.xy),2.);
        vec2 bq=mod(floor(gl_FragCoord.xy*.5),2.);
        float threshold=(4.*(2.*bp.x+3.*bp.y-4.*bp.x*bp.y)+2.*bq.x+3.*bq.y-4.*bq.x*bq.y+.5)/16.;
        if(threshold>=canopyKeep)discard;
      }
    }
  }
`;
