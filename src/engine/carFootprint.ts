import type { Car, Point } from "./types";

export type VehicleFootprint = Pick<Car, "x" | "z" | "angle" | "panels">;

// The bumper dimensions match the voxel body. Wheels and mirrors are
// deliberately not separate obstacles so the character can slide past them.
export function distanceToCar(car: VehicleFootprint, x: number, z: number) {
  const dx = x - car.x, dz = z - car.z;
  const c = Math.cos(car.angle), s = Math.sin(car.angle);
  const localX = dx * c - dz * s, localZ = dx * s + dz * c;
  const nose = 2.065 - (car.panels?.front ?? 0) * .53;
  const tail = 2.065 - (car.panels?.rear ?? 0) * .49;
  const sideClearance = Math.abs(localX) - 1;
  const endClearance = Math.max(localZ - nose, -localZ - tail);
  return Math.hypot(Math.max(0, sideClearance), Math.max(0, endClearance))
    + Math.min(Math.max(sideClearance, endClearance), 0);
}

export function carOverlaps(car: VehicleFootprint, x: number, z: number, radius: number) {
  return Math.abs(x-car.x) < 2.5+radius && Math.abs(z-car.z) < 2.5+radius
    && distanceToCar(car,x,z)<radius;
}

export function carBlocksStep(car: VehicleFootprint, from: Point, x: number, z: number, radius: number) {
  const next = distanceToCar(car,x,z);
  if(next>=radius)return false;
  const last = distanceToCar(car,from.x,from.z);
  // A legacy save or collision may begin inside a hull. Only motion that
  // reduces penetration is allowed before ordinary solid collision resumes.
  return last>=radius || next <= last + 1e-7;
}
