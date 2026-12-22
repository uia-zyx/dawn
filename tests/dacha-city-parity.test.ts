import { expect, test } from "vitest";
import { planEpisode } from "../src/engine/episodeLayout";
import { atBuilding, generate, roadDistance, shore } from "../src/engine/region";
import type { Point } from "../src/engine/types";

// Authored/selected drive positions as saved by the published 0.9.9
// opening, before secondary city streets were introduced. Older saves
// may already have the dacha car parked at these exact coordinates.
const anchors = [
  ["dawn", [-16, 25.35], [-99, 24], [-1, 0], [0, 1], [-125, 25.35]],
  ["winter", [34.65, 54], [36, -29], [0, -1], [-1, 0], [34.65, -55]],
  ["north", [3, -4.35], [86, -3], [1, 0], [0, -1], [112, -4.35]],
  ["Аврора", [-6.65, 50], [-8, 88], [0, 1], [1, 0], [-6.65, 114]],
  ["6", [-15, 167.35], [-53, 166], [-1, 0], [0, 1], [-79, 167.35]],
  ["bridge", [2.35, -17], [1, 66], [0, 1], [1, 0], [2.35, 92]],
  ["holiday", [-60, 12.65], [23, 14], [1, 0], [0, 1], [49, 12.65]],
] as const;

test("secondary streets preserve the established dacha route and live van lane on seven seeds",()=>{
  for(const [seed,park,junction,road,cross,exit] of anchors){
    generate(seed);
    const {drive}=planEpisode(seed);
    for(const [got,want] of [[drive.park,park],[drive.junction,junction],[drive.road,road],
      [drive.cross,cross],[drive.exit,exit]] as const){
      expect(got.x,seed).toBeCloseTo(want[0],8);
      expect(got.z,seed).toBeCloseTo(want[1],8);
    }
    const check=(p:Point)=>{
      expect(roadDistance(p.x,p.z),seed).toBeLessThan(3.05);
      expect(shore(p.x,p.z),seed).toBeGreaterThan(.6);
      expect(atBuilding(p,.9),seed).toBeUndefined();
    };
    const length=(drive.junction.x-drive.park.x)*drive.road.x+
      (drive.junction.z-drive.park.z)*drive.road.z;
    for(let i=0;i<=length+10;i+=1.25)
      check({x:drive.park.x+drive.road.x*i,z:drive.park.z+drive.road.z*i});
    for(let i=0;i<=15;i+=1.25)
      check({x:drive.junction.x+drive.cross.x*i,z:drive.junction.z+drive.cross.z*i});
  }
},16000);
