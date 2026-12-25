import {mergePickups,type PickupItem} from "../config/inventoryItems";
type PickupNotice={items:PickupItem[];serial:number};
let current:PickupNotice|undefined,serial=0;
const listeners=new Set<()=>void>();
const publish=()=>{for(const listener of listeners)listener();};
export const getPickup=()=>current;
export function subscribePickup(listener:()=>void){
  listeners.add(listener);
  return ()=>{listeners.delete(listener);};
}
export function clearPickup(token?:number){
  if(!current||token!==undefined&&current.serial!==token)return;
  current=undefined;publish();
}
// A DOM-free event bus keeps collision/geometry and synthetic tests independent
// of the React store, game input listeners, WebGL and scene initialization.
export function announcePickup(items:readonly PickupItem[]){
  const added=mergePickups(items);
  if(!added.length)return;
  current={items:mergePickups([...(current?.items??[]),...added]).slice(-8),serial:++serial};
  publish();
}
