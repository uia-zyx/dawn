import {dryRoadPercentPerMeter} from "./fuelTransfer";
import {qualityProfiles} from "./qualityProfiles";
export const balance = {
  walk: 4.7,
  sprint: qualityProfiles.movement.sprint,
  crouch: 2.1,
  staminaCost: qualityProfiles.movement.staminaCost,
  saveInterval: 15,
  maxInfected: 12,
  /** @deprecated Dry sedan approximation; simulation uses liters. */
  fuelPerMeter: dryRoadPercentPerMeter("sedan"),
  meleeReach: 2.2,
  meleeDamage: 55,
  meleeCost: 14,
  hunger: 0.11,
  thirst: 0.17,
  fatigue: 0.09,
  memory: 4,
  sight: [13, 10, 9, 6, 8],
  hearing: [1, 0.7, 0.85, 1, 0.6],
  difficulty: { easy: 0.6, normal: 1, hard: 1.55 },
};
export const initialSupplies = () => ({
  food: 2,
  water: 2,
  parts: 3,
  fuel: 1,
  bandages: 1,
  wood: 0,
  molotov: 2,
});
export const initialVitals = () => ({
  hunger: 100,
  water: 100,
  rest: 100,
  temp: 37,
  bleeding: false,
});
