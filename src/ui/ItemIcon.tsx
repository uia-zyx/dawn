import type {ItemId} from "../config/inventoryItems";
import {useId} from "react";

/** Original low-poly item illustrations, SVG rather than network assets.
 * Each view uses the same indirect light, outline and grounded shadow. */
export function ItemIcon({id,className=""}:{id:ItemId;className?:string}){
  const u=useId(), shade=u+"-shade";
  const water=id==="water"||id==="rawWater";
  const fuel=id==="fuel"||id==="fuelStock";
  const ammo=id==="ammo"||id==="rifleAmmo"||id==="pistolAmmo"||id==="shotgunAmmo";
  const body=()=>{
    if(id==="pack") return <>
      <path d="M25 14Q23 3 35 3q12 0 11 11" stroke="#4b4130" strokeWidth="5" fill="none"/>
      <path d="M18 10L45 10 54 22 54 65 45 76 17 76 10 66 10 22Z" fill="#594e35"/>
      <path d="M19 11L43 11 49 18 47 27 16 28 13 20Z" fill="#a8986d"/>
      <path d="M17 27L47 26 48 67 18 69Z" fill="#88764f"/>
      <path d="M49 22L54 26 54 64 48 69 47 31Z" fill="#645337"/>
      <path d="M6 38L13 34 15 64 9 68 5 61Z M54 37L62 40 61 63 54 68Z" fill="#716047"/>
      <path d="M19 43L46 42 46 62 43 66 20 67 17 63Z" fill="#a28d60"/>
      <path d="M20 47L44 46" stroke="#5b4b30" strokeWidth="2"/>
      <path d="M21 13L23 43M39 13L40 42" stroke="#40382a" strokeWidth="4"/>
      <path d="M20 34h6v7h-6zM37 33h6v7h-6z" fill="#ccb382" stroke="#473b2b" strokeWidth="1.5"/>
      <path d="M30 50h6v9h-6z" fill="#786344" stroke="#c5b07c"/>
      <path d="M17 72L43 72 47 69" fill="none" stroke="#c3a97a" strokeWidth="1.3"/>
    </>;
    if(id==="crate") return <>
      <path d="M6 29L34 16 60 28 34 42Z" fill="#c19d67"/>
      <path d="M6 29L34 42 34 67 6 54Z" fill="#8b673f"/>
      <path d="M34 42L60 28 60 53 34 67Z" fill="#6c5134"/>
      <path d="M6 35L34 48 60 34M6 45L34 58 60 44" fill="none" stroke="#493a29" strokeWidth="1.4"/>
      <path d="M13 30L40 42 40 64 34 67 34 42 7 30Z" fill="#d0aa72"/>
      <path d="M45 22L55 26 30 39 22 35Z" fill="#dfbc83"/>
      <path d="M42 49L52 44 52 51 42 56Z" fill="#a59c7d"/>
    </>;
    if(id==="food") return <>
      <path d="M13 22L48 16 58 25 56 62 15 70 8 61Z" fill="#8d7a4e"/>
      <path d="M13 22L48 16 53 22 49 62 15 68 10 61Z" fill="#c5b482"/>
      <path d="M15 28L48 23 48 54 15 61Z" fill="#aa935d"/>
      <path d="M19 34L43 30 43 50 19 54Z" fill="#e1cf9b"/>
      <path d="M20 39L39 35M20 43L37 39M20 48L31 46" stroke="#73603c" strokeWidth="2"/>
      <path d="M12 23L48 17M13 63L49 56" stroke="#e5d5a5" strokeWidth="2"/>
    </>;
    if(water) return <>
      <path d="M26 9h15v10l7 10 3 34-7 9H22l-7-10 3-33 8-10Z" fill={id==="water"?"#367c99":"#536e60"}/>
      <path d="M28 11h10v13l7 9 2 28-5 7H25l-5-7 2-28 6-9Z" fill={id==="water"?"#75bdd0":"#8ca48a"}/>
      <path d="M24 7h20v11H24Z" fill="#b9c8c5"/>
      <path d="M25 10h18M25 13h18" stroke="#657873" strokeWidth="1.4"/>
      <path d="M20 39Q32 34 46 40L46 56Q33 49 20 56Z" fill={id==="water"?"#dce5db":"#b9bba1"}/>
      <path d="M23 32L25 61M43 35L44 63" stroke="#f0f8e477" strokeWidth="2"/>
      {id==="rawWater"?<path d="M27 48q8-10 14 0-5 8-14 0" fill="#6d8066"/>:<path d="M33 40Q26 47 33 51q8-4 0-11Z" fill="#4a8aaa"/>}
    </>;
    if(id==="med") return <>
      <path d="M25 24v-9h15v9" fill="none" stroke="#bfae9a" strokeWidth="5"/>
      <path d="M10 28L52 23 60 33 57 60 15 67 7 58Z" fill="#615b52"/>
      <path d="M10 28L52 23 55 31 52 57 13 63 10 55Z" fill="#d3cdc0"/>
      <path d="M52 30L59 33 57 60 51 57Z" fill="#aca69a"/>
      <path d="M28 32h10v10h11v10H38v10H28V52H17V42h11Z" fill="#b74e45"/>
      <path d="M10 54L51 48" stroke="#8f887a" strokeWidth="1.5"/>
      <path d="M15 61l7-1v-5l-7 1Z M44 56l7-1v-5l-7 1Z" fill="#6e6960"/>
    </>;
    if(id==="bandages") return <>
      <path d="M14 37L24 25 48 28 57 42 51 58 25 64 13 52Z" fill="#ad9d7e"/>
      <ellipse cx="22" cy="44" rx="14" ry="17" fill="#e2d7b6" transform="rotate(-16 22 44)"/>
      <ellipse cx="22" cy="44" rx="7" ry="9" fill="#8c7b60" transform="rotate(-16 22 44)"/>
      <ellipse cx="22" cy="44" rx="3" ry="5" fill="#524739"/>
      <path d="M32 29L50 31M34 34L53 36M34 40L55 43M34 46L55 49M33 52L51 55" stroke="#dcceb2" strokeWidth="1.2"/>
      <path d="M36 58L50 56 61 62 56 69 35 65Z" fill="#c9bc9c"/>
    </>;
    if(id==="parts") return <>
      <path d="M14 18L32 18 35 23 29 32 20 32 17 41 34 61 28 69 20 66 6 46 11 35 8 26Z" fill="#8f9c9b" stroke="#3b4949" strokeWidth="2"/>
      <path d="M16 20L16 28 23 31 28 25 28 19" fill="#28383a"/>
      <path d="M36 35L42 30 48 33 51 29 57 34 55 40 60 45 57 53 51 53 47 59 39 57 37 52 30 48 33 40Z" fill="#647777" stroke="#354546" strokeWidth="2"/>
      <circle cx="45" cy="45" r="8" fill="#aeb6af"/><circle cx="45" cy="45" r="4" fill="#344648"/>
      <path d="M15 42L28 59" stroke="#d1d2c8" strokeWidth="2"/>
    </>;
    if(fuel) return <>
      <path d="M16 21L23 14 45 14 53 21 55 62 49 69 16 69 10 61Z" fill="#554f36"/>
      <path d="M18 24L44 20 49 27 49 62 16 66 14 59Z" fill="#a49b52"/>
      <path d="M24 14L24 8 44 8 44 20 37 20 37 14Z" fill="#7f7644"/>
      <path d="M42 16L53 12 57 17 49 23Z" fill="#aa9954"/>
      <path d="M19 31L45 57M44 31L19 57" stroke="#665f35" strokeWidth="4"/>
      <path d="M20 33L44 55M44 33L20 55" stroke="#d0bd6d" strokeWidth="1.5"/>
      <path d="M15 25L14 56" stroke="#d8c47e" strokeWidth="2"/>
    </>;
    if(id==="wood") return <>
      <path d="M11 55L36 12 49 17 24 61Z" fill="#987345"/>
      <path d="M24 61L49 17 54 22 29 66Z" fill="#5a4531"/>
      <path d="M10 56L23 59 29 66 16 63Z" fill="#bd9867"/>
      <path d="M18 47L41 17M21 52L44 22" stroke="#d3ab72" strokeWidth="1.3"/>
      <path d="M29 52L49 24 58 28 40 59Z" fill="#b38b57"/>
      <path d="M40 59L58 28 61 34 43 65Z" fill="#795a37"/>
      <path d="M35 55L53 30" stroke="#d7ae77" strokeWidth="1.2"/>
    </>;
    if(id==="molotov") return <>
      <path d="M26 21L26 11 37 9 41 21 49 32 48 61 42 70 21 68 17 59 18 34Z" fill="#4e6651"/>
      <path d="M28 24L37 22 45 34 44 60 39 65 23 64 21 56 23 34Z" fill="#859777"/>
      <path d="M21 48L44 47 44 60 39 65 23 64Z" fill="#9b7f4c"/>
      <path d="M26 15L37 14 38 6 43 3 46 7 38 20 28 22Z" fill="#bfa982"/>
      <path d="M25 33L28 59" stroke="#c4d2a4" strokeWidth="1.8"/>
      <path d="M20 40L47 37 47 44 20 47Z" fill="#d0bea0"/>
    </>;
    if(id==="fish") return <>
      <path d="M52 35L62 25 60 51 52 43 44 49 24 58 9 49 5 39 12 30 29 26 43 30Z" fill="#6c8c7e"/>
      <path d="M11 37L25 28 43 31 52 38 43 43 24 51 10 46Z" fill="#aac0a5"/>
      <path d="M13 46L24 50 43 43 51 38 45 49 24 58Z" fill="#879783"/>
      <path d="M28 29L36 17 43 30M29 48L37 57 43 43" fill="#7b9985"/>
      <path d="M18 32L19 49M26 33L32 36 26 41M34 32L40 35 34 41" fill="none" stroke="#526f61" strokeWidth="1.3"/>
      <circle cx="12" cy="38" r="3" fill="#303c38"/><circle cx="11" cy="37" r="1" fill="#d9e3c9"/>
    </>;
    if(id==="flashlight") return <>
      <path d="M19 53L40 22 49 24 29 59Z" fill="#343d3b"/>
      <path d="M40 22L45 12 58 21 49 33Z" fill="#766d48"/>
      <path d="M45 12L49 9 61 18 58 21Z" fill="#ac9c66"/>
      <path d="M49 11L59 19" stroke="#f0dc9c" strokeWidth="4"/>
      <path d="M20 49L31 55M23 44L34 50M27 39L37 44M31 34L41 40" stroke="#69716a" strokeWidth="2"/>
      <path d="M16 53L28 61 32 55 20 48Z" fill="#242d2b"/>
    </>;
    if(ammo) return <>
      <path d="M8 40L39 33 57 42 51 63 18 69 8 59Z" fill="#66563c"/>
      <path d="M8 40L39 33 57 42 24 50Z" fill="#bfaa78"/>
      <path d="M8 40L24 50 24 68 9 58Z" fill="#98835b"/>
      <path d="M24 50L57 42 51 63 24 68Z" fill="#776540"/>
      {[0,1,2].map((n)=>{
        const x=19+n*12,y=35-n*3,base=id==="shotgunAmmo"?"#ac584b":id==="rifleAmmo"?"#9da079":id==="pistolAmmo"?"#9a967b":"#c3ab65";
        return <g key={n} transform={'translate('+x+' '+y+') rotate(-12)'}><path d="M-4 8L-4-10 0-21 4-10 4 8Z" fill={base}/><path d="M-4-10L0-21 4-10Z" fill="#73674c"/><path d="M-4 3H4V8H-4Z" fill="#d3bc7d"/><path d="M-2-8V1" stroke="#e4d299"/></g>;
      })}
      <path d="M31 53L49 49 48 56 31 60Z" fill="#b8aa87"/>
    </>;
    return <>
      {[0,1,2].map((n)=><g key={n} transform={'translate('+(15+n*15)+' '+(62-n*5)+') rotate(35)'}><path d="M0-6V-55" stroke={id==="arrows"?"#a68b5c":"#778d8d"} strokeWidth="3.3"/><path d="M0-62L-5-49H5Z" fill="#b7c3bb"/><path d="M0-4L-6 7V-11L0-19 6-11V7Z" fill={id==="arrows"?"#ab8364":"#8c9c96"}/></g>)}
    </>;
  };
  return <svg className={"item-art "+className} viewBox={id==="pack"?"0 0 67 86":"0 0 67 84"} aria-hidden="true" focusable="false">
    <defs><radialGradient id={shade}><stop offset="0" stopColor="#060b0a" stopOpacity=".8"/><stop offset="1" stopColor="#060b0a" stopOpacity="0"/></radialGradient></defs>
    <ellipse cx="34" cy="73" rx="29" ry="8" fill={'url(#'+shade+')'}/>
    <g strokeLinejoin="round">{body()}</g>
  </svg>;
}
