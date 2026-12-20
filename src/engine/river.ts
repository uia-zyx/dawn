import type { Point } from "./types";
import { cell, excavated, roadDistance, shore } from "./region";
export const swimming = ({ x, z }: Point) =>
  shore(x, z) < 0 && (roadDistance(x, z) > 3.6 || excavated.has(cell(x, z)));
export const bank = ({ x, z }: Point) => shore(x, z) >= 0 && shore(x, z) < 3.75;
