import type {WalkMode} from "../config/walkDirection";
const modes:WalkMode[]=["hybrid","world","cursor"];
let mode:WalkMode="hybrid";
try {
  const saved=localStorage.getItem("ds.walkDirection") as WalkMode;
  if(modes.includes(saved))mode=saved;
}catch{}
export const walkMode=()=>mode;
export const cursorWalking=()=>mode!=="world";
export function walkModeLabel(){
  return mode==="hybrid"?"W к курсору · A/D по экрану":mode==="world"?"WASD по экрану":"WASD относительно курсора";
}
export function toggleCursorWalking(){
  mode=modes[(modes.indexOf(mode)+1)%modes.length];
  try {localStorage.setItem("ds.walkDirection",mode);}catch{}
}
