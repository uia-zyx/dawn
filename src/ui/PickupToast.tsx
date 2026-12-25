import {useEffect} from "react";
import {useUI} from "./store";
import {inventoryItems,itemAmount} from "../config/inventoryItems";
import {ItemIcon} from "./ItemIcon";
import "./inventory.css";

export function PickupToast(){
  const pickup=useUI(s=>s.pickup);
  const menu=useUI(s=>s.menu);
  const film=useUI(s=>s.film);
  useEffect(()=>{
    if(!pickup)return;
    const token=pickup.serial;
    const timer=setTimeout(()=>{
      if(useUI.getState().pickup?.serial===token)useUI.setState({pickup:undefined});
    },3600);
    return ()=>clearTimeout(timer);
  },[pickup?.serial]);
  if(!pickup||menu||film)return null;
  return <aside className="pickup-toast" role="status" aria-label="Получено" aria-live="polite">
    <div className="pickup-heading"><span>В РЮКЗАКЕ</span><small>Получено</small></div>
    <ul>{pickup.items.map(item=><li key={item.id+":"+String(item.unit??"")} data-item={item.id}>
      <ItemIcon id={item.id}/><span>{inventoryItems[item.id].name}</span>
      <b>+{itemAmount(item.count)}{item.unit?" "+item.unit:""}</b>
    </li>)}</ul>
  </aside>;
}
