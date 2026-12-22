import {describe,expect,it} from "vitest";
import {footContact,fromTerrain,kneeJoint,localFoot,smoothYaw,treadOffset} from "../src/engine/footRig";
import {humanLook} from "../src/config/humanLook";
describe("contact-aware character art",()=>{
  it("does not slide planted feet with pelvis rotation and replants within reach",()=>{
    const old={x:5,z:7,swing:false};
    expect(footContact(old,{x:5.3,z:7.1},{x:5.04,z:7.1},false,.016)).toBe(old);
    expect(footContact(old,{x:5.9,z:7.1},{x:5.75,z:7.1},false,.016).x).toBeGreaterThan(5);
    expect(footContact(old,{x:5.3,z:7.1},{x:5.04,z:7.1},true,.016).x).toBeGreaterThan(5);
    const local={x:.24,z:-.12},pos={x:-9,z:5};
    const roundtrip=fromTerrain(pos,-2.8,localFoot(pos,-2.8,local));
    expect(roundtrip.x).toBeCloseTo(local.x);
    expect(roundtrip.z).toBeCloseTo(local.z);
  });
  it("turns across angle wrap without taking the long path",()=>{
    expect(smoothYaw(3.13,-3.13,.025)).toBeLessThan(-3.13);
    expect(smoothYaw(0,Math.PI,.016,20,.17)).toBeGreaterThan(2.96);
  });
  it("maintains leg bone distances when the ankle is reachable and bends toward the pole",()=>{
    const hip={x:.15,y:.74,z:0},ankle={x:.17,y:.16,z:.12};
    const knee=kneeJoint(hip,ankle,{x:0,y:0,z:1});
    const length=(a:typeof hip,b:typeof hip)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
    expect(length(hip,knee)).toBeCloseTo(.38);
    expect(length(knee,ankle)).toBeCloseTo(.37);
    expect(knee.z).toBeGreaterThan(ankle.z);
    expect(treadOffset(1,.02,2.8)).toBe(treadOffset(1,.22,2.8));
    expect(treadOffset(1,.02,2.8)).toBeGreaterThan(treadOffset(1,.29,2.8));
    expect(treadOffset(2,.02,2.8)).toBeLessThan(treadOffset(2,.29,2.8));
  });
  it("varies faces, hair, garments and silhouettes deterministically",()=>{
    const styles=Array.from({length:80},(_,id)=>humanLook(id));
    expect(new Set(styles.map(s=>s.style)).size).toBe(6);
    expect(new Set(styles.map(s=>s.skin)).size).toBe(7);
    expect(new Set(styles.map(s=>s.haircut)).size).toBe(6);
    expect(humanLook(32)).toEqual(humanLook(32));
    expect(styles.every(s=>s.build>.86&&s.build<1.12)).toBe(true);
  });
});
