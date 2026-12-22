import {expect,test} from "vitest";
import {birdScreenOffset,fallBird,raySphere,shotDirection} from "../src/config/birdAim";
import {cameraHeight,cameraDepth,screenToGroundZ} from "../src/config/cameraView";

test("crosshair projection follows a flying bird rather than its ground shadow",()=>{
 const camera={x:0,y:cameraHeight,z:cameraDepth,right:20,top:15};
 const bird={x:5,y:4.14,z:-3};
 const nx=bird.x/camera.right;
 const ny=(bird.z-camera.z+(camera.y-bird.y)*cameraDepth/cameraHeight)/(camera.top*screenToGroundZ);
 const d=birdScreenOffset(camera,nx,ny,bird);
 expect(d.x).toBeCloseTo(0);expect(d.y).toBeCloseTo(0);
 expect(Math.abs(birdScreenOffset(camera,nx,ny,{...bird,y:0}).y)).toBeGreaterThan(2);
});
test("3D trajectory hits elevated targets and honors range/spread",()=>{
 const origin={x:0,y:1.15,z:0},target={x:7,y:4.6,z:0};
 const ray=shotDirection(origin,target);
 expect(raySphere(origin,ray,target,.46,30)).toBeDefined();
 expect(raySphere(origin,ray,target,.46,5)).toBeUndefined();
 expect(raySphere(origin,shotDirection(origin,target,.25),target,.46,30)).toBeUndefined();
 expect(raySphere(origin,shotDirection(origin,{x:7,y:0,z:0}),target,.46,30)).toBeUndefined();
});
test("a killed airborne bird falls continuously and rests at ground level",()=>{
 const step=fallBird(4,0,.2);expect(step.height).toBeCloseTo(3.8038);expect(step.velocity).toBeCloseTo(-1.962);
 let a={height:4,velocity:0};for(let i=0;i<120;i++)a=fallBird(a.height,a.velocity,1/60);
 expect(a).toEqual({height:.02,velocity:0});
});
