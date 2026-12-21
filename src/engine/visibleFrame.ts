// Treat a cleared backbuffer as different from a dark or foggy valid frame.
export function isClearPatch(
  pixels: ArrayLike<number>,
  clear: ArrayLike<number>,
  tolerance = 6,
) {
  if (pixels.length < 4 || pixels.length % 4 !== 0) return false;
  let same = 0,
    black = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (
      Math.abs(pixels[i] - clear[0]) +
        Math.abs(pixels[i + 1] - clear[1]) +
        Math.abs(pixels[i + 2] - clear[2]) <=
      tolerance
    )
      same++;
    if (pixels[i] + pixels[i + 1] + pixels[i + 2] <= 3) black++;
  }
  return Math.max(same, black) / (pixels.length / 4) > 0.993;
}
