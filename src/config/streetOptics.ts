/** A small effective area bounds the near field of the finite lens; the
 * downward hood suppresses back/side light rather than changing exposure. */
export const streetOptics={radius:.40, leakage:.025, lowCos:.05, fullCos:.72} as const;
export function streetAttenuation(distanceSquared:number,cosine:number,radius:number,leakage:number){
 const finite=distanceSquared/(Math.max(1.e-6,distanceSquared+radius*radius));
 const u=Math.max(0,Math.min(1,(cosine-streetOptics.lowCos)/(streetOptics.fullCos-streetOptics.lowCos)));
 return finite*(leakage+(1-leakage)*u*u*(3-2*u));
}
