import {expect,test} from "vitest";
import {routeRemainingDistance} from "../src/config/routeGuide";
test("road estimate follows curves and safely accounts for off-route travel",()=>{
 const road=[{x:0,z:0},{x:0,z:10},{x:10,z:10},{x:10,z:20}];
 expect(routeRemainingDistance(road,{x:0,z:0})).toBe(30);
 expect(routeRemainingDistance(road,{x:0,z:5})).toBe(25);
 expect(routeRemainingDistance(road,{x:5,z:10})).toBe(15);
 expect(routeRemainingDistance(road,{x:13,z:15})).toBeCloseTo(8);
 expect(routeRemainingDistance(road,{x:10,z:20})).toBe(0);
});
