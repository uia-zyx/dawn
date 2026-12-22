/** Compose post-light accents before Babylon's fog, on either pipeline. */
export function dawnBeforeFog(code:string) {
  return `
    #ifdef PBR
      #define dawnComposedColor finalColor
    #else
      #define dawnComposedColor color
    #endif
    ${code.replace(/\bcolor\.rgb/g,"dawnComposedColor.rgb")}
    #undef dawnComposedColor
  `;
}

/** The authored fog curves already emit transmittance. PBR's conversion
 * of that scalar to linear space would square the scene-wide haze only for
 * PBR receivers, while the mist tint itself is already bound in linear. */
export const dawnFogTransmittance={
  "!fog=toLinearSpace\\(fog\\);":"fog=clamp(fog,0.0,1.0); // DAWN_FOG_TRANSMITTANCE",
};
