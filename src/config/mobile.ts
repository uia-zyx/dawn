/** Screen-space analogue joystick. Direction is independent of cursor-facing
 * keyboard modes; strength falls smoothly to zero inside the dead zone. */
export function touchVector(dx:number,dy:number,radius:number,deadZone=.13) {
  const d=Math.hypot(dx,dy), ratio=Math.min(1,d/Math.max(1,radius));
  if(!Number.isFinite(d)||ratio<=deadZone||d===0)return {x:0,y:0};
  const magnitude=(ratio-deadZone)/(1-deadZone);
  return {x:dx/d*magnitude,y:dy/d*magnitude};
}
export function mobileDevice(coarse:boolean,touchPoints:number,shortSide:number) {
  return touchPoints>0&&(coarse||shortSide<=640);
}
export function readMobileDevice(){
  return mobileDevice(window.matchMedia("(pointer: coarse)").matches,
    navigator.maxTouchPoints||0,Math.min(innerWidth,innerHeight));
}
