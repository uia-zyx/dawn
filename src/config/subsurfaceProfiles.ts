/** Scene-scale thickness and diffusion parameters for Burley diffuse
 * transmission, not a screen-space blur or alpha blending. */
export const transmissionProfiles={
  skin:{min:.060,max:.095,intensity:.40,low:.26,
    color:[.99,.64,.50],distance:[.29,.125,.082]},
  foliage:{min:.006,max:.100,intensity:.86,low:.58,
    color:[.87,.98,.69],distance:[.162,.362,.084]},
} as const;

/** Babylon packs red = thickness and blue = transmission amount.
 * Bark/branches and the loose ground litter share the alpha-cutout atlas,
 * but the zero mask prevents live-leaf transmission on woody material. */
export function foliageThicknessPixels(){
  const thickness=[.18,.43,.20,.31,.40,.41,.37,.38,.23,.26,.42,.27,.68,1,1,.69];
  const transmission=[1,.82,.96,.85,.67,.76,.72,.74,.85,.93,.85,.86,.27,0,0,.32];
  return Uint8Array.from(thickness.flatMap((t,i)=>[
    Math.round(255*t),0,Math.round(255*transmission[i]),255,
  ]));
}

/** Packed linear material map in Babylon's native (non-glTF) channel
 * convention: red thickness, blue transmission mask, green refraction (zero).
 * The atlas's blade/leaf veins and silhouette give thinner edges and thicker
 * stems; bark slots remain opaque even when backlit. No new per-chunk resource. */
export function foliageTransmissionAtlas(rgba:Uint8ClampedArray,width:number,height:number,tileSize:number){
  const profile=foliageThicknessPixels(),data=new Uint8Array(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=(y*width+x)*4,tile=Math.min(15,Math.floor(x/tileSize)),j=tile*4;
    const alpha=rgba[i+3]/255,luma=rgba[i]/255;
    const standing=tile===2||tile===3||tile===8||tile===11;
    const base=standing?Math.max(0,(y/height-.47)/.53):0;
    const thin=Math.max(.12,Math.min(1,.95-alpha*.18-luma*.35+base*.45));
    data[i]=Math.round(profile[j]*thin);
    data[i+1]=0;
    data[i+2]=Math.round(profile[j+2]*(.70+.30*luma)*(1-base*.28));
    data[i+3]=255;
    // Transparent pixels are not sampled by the alpha-cutout pass. Keep
    // adjacent edge texels' transmission continuous during mip filtering.
    if(profile[j+2]===0){data[i]=255;data[i+2]=0;}
  }
  return data;
}
