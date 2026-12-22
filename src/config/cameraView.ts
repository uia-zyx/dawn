// Orthographic gameplay view: a slightly shallower pitch exposes façades
// and tree volume while retaining the original top-down aiming model.
export const cameraHeight=34,cameraDepth=31;
export const cameraRatio=cameraDepth/cameraHeight;
export const screenToGroundZ=Math.hypot(cameraHeight,cameraDepth)/cameraHeight;
export function aimGround(cameraZ:number,cameraY:number,screenY:number,halfHeight:number,floorHeight:number,groundY:number) {
  return cameraZ-(cameraY-1-floorHeight-groundY)*cameraRatio+screenY*halfHeight*screenToGroundZ;
}
