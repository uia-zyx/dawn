import {clampAimPoint} from "../config/aimPoint";
export const aimScreen={x:innerWidth/2,y:innerHeight/2};
export function setAimScreen(x:number,y:number){
 const p=clampAimPoint(x,y,innerWidth,innerHeight);
 aimScreen.x=p.x;aimScreen.y=p.y;
 const dot=document.getElementById("crosshair");
 if(dot){dot.style.left=p.x+"px";dot.style.top=p.y+"px";}
}
addEventListener("resize",()=>setAimScreen(aimScreen.x,aimScreen.y));
