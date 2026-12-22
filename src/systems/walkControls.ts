let relative=true;
try { relative=localStorage.getItem("ds.walkDirection")!=="world"; } catch {}
export const cursorWalking=()=>relative;
export function toggleCursorWalking(){
  relative=!relative;
  try {localStorage.setItem("ds.walkDirection",relative?"cursor":"world");}catch{}
}
