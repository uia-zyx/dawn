import {useEffect,useSyncExternalStore} from "react";
import {clearPickup,getPickup,subscribePickup} from "../systems/lootFeedback";
import {useUI} from "./store";
import {inventoryItems,itemAmount} from "../config/inventoryItems";
import {ItemIcon} from "./ItemIcon";
import "./inventory.css";

export function PickupToast(){
  const pickup=useSyncExternalStore(subscribePickup,getPickup,getPickup);
  const menu=useUI(s=>s.menu);
  const film=useUI(s=>s.film);
  useEffect(()=>{
    if(!pickup)return;
    const token=pickup.serial;
    const timer=setTimeout(()=>{
      clearPickup(token);
    },Math.min(8500,Math.max(4200,2500+pickup.items.length*700)));
    return ()=>clearTimeout(timer);
  },[pickup?.serial]);
  useEffect(()=>{if(menu)clearPickup();},[menu]);
  if(!pickup||menu||film)return null;
  return <aside className="pickup-toast" role="status" aria-label="Получено" aria-live="polite">
    <div className="pickup-heading"><span>В РЮКЗАКЕ</span><small>Получено</small></div>
    <ul>{pickup.items.map(item=><li key={item.id+":"+String(item.unit??"")} data-item={item.id}>
      <ItemIcon id={item.id}/><span>{inventoryItems[item.id].name}</span>
      <b>+{itemAmount(item.count)}{item.unit?" "+item.unit:""}</b>
    </li>)}</ul>
  </aside>;
}
