export const sky = {
  light: 1,
  rgb: [0.57, 0.75, 0.83],
  // Ungraded gameplay fog color (after the clock/weather and zone override).
  fogRGB: [0.57,0.75,0.83] as [number,number,number],
  rain: 0,
  wetness: 0,
  snow: 0,
  storm: 0,
  cold: 0,
};

export function setSkyFogColor(r:number,g:number,b:number){
 const c=sky.fogRGB;c[0]=r;c[1]=g;c[2]=b;return c;
}
