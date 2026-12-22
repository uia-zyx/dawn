import {test,expect} from "vitest";
import {cameraHeight,cameraDepth,cameraRatio,aimGround,screenToGroundZ} from "../src/config/cameraView";
test("screen and terrain inverse mapping agrees at a changed camera pitch and raised floor",()=>{
  for(const ground of [0,2.1,14.4])for(const floor of [0,2.8,11.2]){
    const pz=123,py=ground+floor, cameraZ=pz+cameraDepth,cameraY=py+cameraHeight;
    expect(aimGround(cameraZ,cameraY,0,12,floor,ground)).toBeCloseTo(pz+cameraRatio);
    const y=.43;
    expect(aimGround(cameraZ,cameraY,y,12,floor,ground)-aimGround(cameraZ,cameraY,0,12,floor,ground)).toBeCloseTo(y*12*screenToGroundZ);
  }
  expect(cameraDepth/cameraHeight).toBeGreaterThan(26/34);
});
