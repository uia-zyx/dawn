import {
  holeDepthScale,
  tireSupports,
  fitSuspension,
  type Supports,
} from "../config/suspension";
import { elevation } from "./region";
import { roadCutAt } from "./roadCutGrid";
import type { Car } from "./types";
export function roadAxleDefects(car: Car) {
  const s = Math.sin(car.angle),
    c = Math.cos(car.angle);
  return tireSupports.map(
    ([side, axle]) =>
      roadCutAt(car.x + side * c + axle * s, car.z - side * s + axle * c) /
      holeDepthScale,
  );
}
export function suspensionAt(car: Car) {
  const base = elevation(car.x, car.z),
    s = Math.sin(car.angle),
    c = Math.cos(car.angle);
  const supports = tireSupports.map(([lx, lz]) =>
    Math.max(
      -1,
      Math.min(
        1,
        elevation(car.x + lx * c + lz * s, car.z - lx * s + lz * c) - base,
      ),
    ),
  );
  const { average, roll, pitch } = fitSuspension(
    supports as unknown as Supports,
  );
  return { base, supports, average, roll, pitch };
}
