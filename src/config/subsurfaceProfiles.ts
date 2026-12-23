/** Scene-scale thickness and diffusion parameters for Burley diffuse
 * transmission, not a screen-space blur or alpha blending. */
export const transmissionProfiles={
  skin:{min:.075,max:.105,intensity:.36,low:.24,
    color:[.99,.64,.50],distance:[.29,.125,.082]},
  foliage:{min:.011,max:.140,intensity:.63,low:.43,
    color:[.86,.94,.71],distance:[.123,.29,.066]},
} as const;

/** Babylon packs red = thickness and blue = transmission amount.
 * Bark/branches and the loose ground litter share the alpha-cutout atlas,
 * but the zero mask prevents live-leaf transmission on woody material. */
export function foliageThicknessPixels(){
  const thickness=[.16,.52,.33,.41,.69,.61,.58,.67,.40,.48,.54,.39,.73,1,1,.77];
  const transmission=[1,.72,.69,.63,.40,.49,.52,.48,.73,.85,.85,.59,.22,0,0,.29];
  return Uint8Array.from(thickness.flatMap((t,i)=>[
    Math.round(255*t),0,Math.round(255*transmission[i]),255,
  ]));
}
