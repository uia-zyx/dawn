import {useState,type CSSProperties} from "react";
import type {BagCounts,ItemId} from "../config/inventoryItems";
import {inventoryItems,itemAmount} from "../config/inventoryItems";
import {ItemIcon} from "./ItemIcon";
import "./inventory.css";

type Stat={name:string;value:number;color:string};
export type InventoryView={
  counts:BagCounts;
  stats:Stat[];
  temperature:number;
  bleeding:boolean;
  weapon:string;
  weaponAmmo:string;
  flashlight:boolean;
  fuelCapacity:number;
  fuelCanister:number;
  shortcut:string;
};
const groups:{title:string;items:ItemId[]}[]=[
  {title:"Провиант",items:["food","water","rawWater","fish"]},
  {title:"Медицина",items:["med","bandages"]},
  {title:"Материалы и топливо",items:["parts","wood","fuel","fuelStock"]},
  {title:"Снаряжение и боезапас",items:["flashlight","molotov","pistolAmmo","ammo","shotgunAmmo","rifleAmmo","arrows","bolts"]},
];

function ItemTile({id,data}:{id:ItemId;data:InventoryView}){
  const n=data.counts[id]??0,info=inventoryItems[id],empty=n===0;
  let amount=id==="flashlight"?data.flashlight?"ВКЛ":"ВЫКЛ":id==="fuelStock"?itemAmount(n)+" л":itemAmount(n);
  const hint=id==="fuel"?data.fuelCanister+" л/шт.":id==="fuelStock"?"до "+data.fuelCapacity+" л":info.hint;
  return <article className={"bag-item"+(empty?" bag-item-empty":"")} data-item={id}
    aria-label={info.name+" · "+amount} title={info.name+" · "+hint}>
    <div className="bag-item-image" style={{"--item-tone":info.color} as CSSProperties}><ItemIcon id={id}/></div>
    <div className="bag-item-detail"><strong>{info.name}</strong><small>{hint}</small></div>
    <span className="bag-count">{amount}</span>
  </article>;
}
export function InventoryPanel({data}:{data:InventoryView}){
  const [all,setAll]=useState(false);
  const resources=Object.entries(data.counts).filter(([id,count])=>id!=="flashlight"&&id!=="pack"&&(count??0)>0).length;
  return <div className="inventory-panel">
    <div className="bag-overview">
      <div className="bag-hero">
        <ItemIcon id="pack"/>
        <div><small>ПОЛЕВОЙ КОМПЛЕКТ</small><strong>Снаряжение</strong><small>{resources} видов припасов</small></div>
      </div>
      <div className="bag-vitals">
        {data.stats.map(s=><div key={s.name} className="bag-stat">
          <span>{s.name}<b>{Math.ceil(s.value)}%</b></span>
          <div className="bag-meter" role="meter" aria-label={s.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.ceil(Math.max(0,Math.min(100,s.value)))}>
            <i style={{width:Math.max(0,Math.min(100,s.value))+"%",background:s.color}}/>
          </div>
        </div>)}
        <div className="bag-status"><span>Температура <b>{data.temperature.toFixed(1)} °C</b></span>
          <span className={data.bleeding?"bag-bleed":""}>{data.bleeding?"Кровотечение":"Ранений с кровотечением нет"}</span></div>
      </div>
    </div>
    <div className="bag-equip"><span>В РУКАХ</span><strong>{data.weapon}</strong><span>{data.weaponAmmo}</span></div>
    <div className="bag-filter" role="group" aria-label="Показывать снаряжение"><button type="button" aria-pressed={!all} onClick={()=>setAll(false)}>В наличии</button><button type="button" aria-pressed={all} onClick={()=>setAll(true)}>Все виды</button></div>
    {groups.map(g=>{const shown=all?g.items:g.items.filter(id=>(data.counts[id]??0)>0||id==="flashlight");return <section className="bag-group" key={g.title}><h3>{g.title}<small>{g.items.filter(id=>(data.counts[id]??0)>0).length} / {g.items.length}</small></h3>
      {shown.length?<div className="bag-grid">{shown.map(id=><ItemTile key={id} id={id} data={data}/>)}</div>:<span className="bag-empty">Пока пусто</span>}
    </section>;})}
    <p className="bag-help">{data.shortcut}. У воды можно набрать воду и рыбачить, у костра — приготовить запас.</p>
  </div>;
}
