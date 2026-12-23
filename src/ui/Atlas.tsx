import { isInfillBuilding } from "../engine/urbanInfill";
import { routeRemainingDistance } from "../config/routeGuide";
import { routeFuelMinimumLiters,tankLiters } from "../config/fuelTransfer";
import { vehicleSpec } from "../config/offroad";
import { compoundDiscoveryKey } from "../engine/compoundPlan";
import { generatedCars } from "../engine/world";
import { episodeMap } from "../engine/episodeLayout";
import { openingRoadPath } from "../systems/episode";
import { chapters } from "../config/expeditionStory";
import { formatDistance } from "../config/expedition";
import { mission } from "../systems/expedition";
import { useEffect, useRef, useState } from "react";
import { world } from "../engine/state";
import {
  roads,
  sites,
  terrain,
  expandAround,
  expedition,
  pruneRegion,
  townDistrictAt,
  urbanDistricts,
  villages,
  powerDistricts,
  mountainAt,
} from "../engine/region";
import { infrastructureTypes } from "../engine/infrastructurePlan";
import { goal } from "../systems/radio";
import { dist } from "../engine/math";
import { cityBlockAt, cityPark } from "../engine/urbanPlan";
import { resumeGame } from "../systems/session";

export function Atlas() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [center, focus] = useState({ x: world.player.x, z: world.player.z });
  const [scale, zoom] = useState(1);
  const [overview, setOverview] = useState(false);
  const [label, setLabel] = useState(
    "Перетаскивайте карту · + / − меняют масштаб",
  );
  const [width, resize] = useState(() =>
    Math.round((600 * innerWidth) / innerHeight),
  );
  const drag = useRef<{ x:number;y:number;id:number } | null>(null);
  const pointers=useRef(new Map<number,{x:number;y:number}>());
  const pinch=useRef<{distance:number;x:number;y:number}|null>(null);
  const zoomScale=(factor:number)=>zoom(v=>Math.max(.25,Math.min(4,v*factor)));
  const resetGesture=()=>{
    pointers.current.clear();drag.current=null;pinch.current=null;
    if(canvas.current)canvas.current.style.transform="";
  };
  const pinchShape=()=>{
    const [a,b]=pointers.current.values();
    return {distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),x:(a.x+b.x)*.5,y:(a.y+b.y)*.5};
  };
  const g = goal(),
    m = mission();
  const remaining=m?routeRemainingDistance(m.trail,world.player):0;
  const car=world.player.car;
  const minimum=car&&m&&remaining>350?routeFuelMinimumLiters(car.style,remaining):undefined;
  const liters=car?tankLiters(vehicleSpec(car.style).liters,car.fuel):0;
  const station=sites.filter(s=>s.kind===12&&dist(s,world.player)<3500).sort((a,b)=>dist(a,world.player)-dist(b,world.player))[0];
  const cityDay =
    world.episode && world.episode.step < 2 ? episodeMap?.office : undefined;
  useEffect(() => {
    const change = () => {resetGesture();resize(Math.round((600 * innerWidth) / innerHeight));};
    addEventListener("resize", change);
    return () => removeEventListener("resize", change);
  }, []);
  useEffect(() => {
    const ctx = canvas.current!.getContext("2d")!;
    const colors = ["#9ddfc2", "#a4d5fb", "#ffc481"];
    if (overview && cityDay) {
      const roads = cityDay.stops
          .map((s) => s.path)
          .concat([world.episode?.step === 1 && episodeMap
            ? [episodeMap.drive.park, episodeMap.drive.exit] : cityDay.returnPath]),
        points = roads.flat();
      const minX = Math.min(...points.map((p) => p.x)),
        maxX = Math.max(...points.map((p) => p.x));
      const minZ = Math.min(...points.map((p) => p.z)),
        maxZ = Math.max(...points.map((p) => p.z));
      const s = Math.min(
        (width - 74) / Math.max(1, maxX - minX),
        484 / Math.max(1, maxZ - minZ),
      );
      const X = (x: number) => width * 0.5 + (x - (minX + maxX) * 0.5) * s;
      const Z = (z: number) => 300 + (z - (minZ + maxZ) * 0.5) * s;
      ctx.fillStyle = "#101e1c";
      ctx.fillRect(0, 0, width, 600);
      ctx.strokeStyle = "#263b33";
      ctx.lineWidth = 1;
      for (let x = 28; x < width; x += 38) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 600);
        ctx.stroke();
      }
      for (let z = 28; z < 600; z += 38) {
        ctx.beginPath();
        ctx.moveTo(0, z);
        ctx.lineTo(width, z);
        ctx.stroke();
      }
      const active =
        world.episode?.step === 1
          ? roads.length - 1
          : (world.episode?.office ?? 0);
      for (const [i, trail] of roads.entries()) {
        ctx.strokeStyle =
          i === active ? "#ffcd73" : i < active ? "#6ac1a4" : "#394f48";
        ctx.lineWidth = i === active ? 3 : 2;
        ctx.beginPath();
        trail.forEach((p, n) =>
          n ? ctx.lineTo(X(p.x), Z(p.z)) : ctx.moveTo(X(p.x), Z(p.z)),
        );
        ctx.stroke();
        const stop = trail.at(-1)!;
        ctx.fillStyle = i === active ? "#ffcd73" : "#a8c0b5";
        ctx.beginPath();
        ctx.arc(X(stop.x), Z(stop.z), i === active ? 7 : 4, 0, Math.PI * 2);
        ctx.fill();
      }
      if (g) {
        ctx.font = "bold 14px monospace";
        ctx.fillStyle = "#ffe5ab";
        ctx.fillText(
          g.place,
          Math.max(12, Math.min(width - 220, X(g.x) - 65)),
          Z(g.z) - 14,
        );
      }
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(X(world.player.x), Z(world.player.z), 5, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    if (overview && expedition.length) {
      const points = expedition.flatMap((s) => s.trail);
      const minX = Math.min(...points.map((p) => p.x)),
        maxX = Math.max(...points.map((p) => p.x));
      const minZ = Math.min(...points.map((p) => p.z)),
        maxZ = Math.max(...points.map((p) => p.z));
      const scale = Math.min(
        (width - 70) / Math.max(1, maxX - minX),
        470 / Math.max(1, maxZ - minZ),
      );
      const x = (p: { x: number }) =>
        width / 2 + (p.x - (minX + maxX) / 2) * scale;
      const z = (p: { z: number }) => 300 + (p.z - (minZ + maxZ) / 2) * scale;
      ctx.fillStyle = "#12221d";
      ctx.fillRect(0, 0, width, 600);
      ctx.strokeStyle = "#294037";
      ctx.lineWidth = 1;
      for (let i = 40; i < width; i += 40) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, 600);
        ctx.stroke();
      }
      for (let j = 40; j < 600; j += 40) {
        ctx.beginPath();
        ctx.moveTo(0, j);
        ctx.lineTo(width, j);
        ctx.stroke();
      }
      let start = 0;
      for (const row of expedition) {
        ctx.strokeStyle = colors[row.chapter];
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (const [i, p] of row.trail.entries())
          if (i) ctx.lineTo(x(p), z(p));
          else ctx.moveTo(x(p), z(p));
        ctx.stroke();
        ctx.fillStyle =
          row.index < world.journey.choices.length
            ? colors[row.chapter]
            : "#284039";
        ctx.beginPath();
        ctx.arc(x(row), z(row), 2.6, 0, Math.PI * 2);
        ctx.fill();
        if (expedition[row.index + 1]?.chapter !== row.chapter) {
          ctx.font = "bold 13px monospace";
          ctx.fillStyle = colors[row.chapter];
          ctx.fillText(
            `${row.chapter + 1}/3 · ${formatDistance(row.cumulative - start)}`,
            Math.min(width - 115, x(row) - 28),
            z(row) - 17,
          );
          start = row.cumulative;
        }
      }
      for (const [p, color] of [
        [world.player, "#fff"],
        [g, "#ffaf15"],
      ] as const) {
        if (!p) continue;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(
          Math.max(8, Math.min(width - 8, x(p))),
          Math.max(8, Math.min(592, z(p))),
          5,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      return;
    }
    const px = (x: number) => width / 2 + (x - center.x) / scale,
      pz = (z: number) => 300 + (z - center.z) / scale;
    const left = center.x - (width * scale) / 2,
      top = center.z - 300 * scale;
    for (let x = left; x < left + width * scale; x += 1024)
      for (let z = top; z < top + 600 * scale; z += 1024)
        expandAround({ x, z });
    pruneRegion(world.player, center);
    const mountains=new Map<string,{name:string;x:number;z:number}>();
    for (let i = 0; i < width; i += 3)
      for (let j = 0; j < 600; j += 3) {
        const t = terrain(left + i * scale, top + j * scale);
        if(t.massif&&!mountains.has(t.massif)){
          const mountain=mountainAt(left+i*scale,top+j*scale);
          if(mountain)mountains.set(t.massif,mountain);
        }
        ctx.fillStyle =
          t.edge < 0
            ? "#3e8294"
            : t.surface === "asphalt" || t.surface === "crossing"
              ? "#545553"
              : t.surface === "sidewalk" || t.surface === "parkPath"
                ? "#908b78"
                : t.surface === "park"
                  ? "#58794f"
                  : t.wet
                    ? "#596846"
                    : t.h >= t.snowline
                      ? "#dcd7c4"
                      : t.h > 5
                        ? "#887e6b"
                        : t.forest > 0.12
                          ? "#2d483b"
                          : "#48593e";
        ctx.fillRect(i, j, 3, 3);
      }
    ctx.fillStyle = "#c1b590";
    for (const p of roads)
      if (
        Math.abs(p.x - center.x) < (width * scale) / 2 &&
        Math.abs(p.z - center.z) < 300 * scale
      )
        ctx.fillRect(
          px(p.x) - 1,
          pz(p.z) - 1,
          Math.max(1.6, 3 / scale),
          Math.max(1.6, 3 / scale),
        );
    if(scale<=3.5){
      ctx.strokeStyle="#c6a575";
      ctx.lineWidth=1;
      ctx.setLineDash([2,4]);
      ctx.beginPath();
      for(const district of powerDistricts.values())for(const {a,b} of district.spans){
        if(Math.max(a.x,b.x)<center.x-width*scale/2 || Math.min(a.x,b.x)>center.x+width*scale/2 ||
           Math.max(a.z,b.z)<center.z-300*scale || Math.min(a.z,b.z)>center.z+300*scale)continue;
        ctx.moveTo(px(a.x),pz(a.z));
        ctx.lineTo(px(b.x),pz(b.z));
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const tracked = openingRoadPath() ?? m?.trail;
    if (tracked) {
      ctx.strokeStyle = "#79d9ee";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      for (const [i, p] of tracked.entries())
        if (i) ctx.lineTo(px(p.x), pz(p.z));
        else ctx.moveTo(px(p.x), pz(p.z));
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.font = "bold 12px monospace";
    ctx.lineWidth = 3;
    const labels: { x: number; y: number; width: number }[] = [];
    for(const mountain of mountains.values()){
      const name="△ "+mountain.name, w=ctx.measureText(name).width+8;
      const x=Math.max(9,Math.min(width-w-9,px(mountain.x)-w/2));
      const y=Math.max(24,Math.min(573,pz(mountain.z)));
      ctx.strokeStyle="#303936";
      ctx.fillStyle="#e4ebdf";
      ctx.strokeText(name,x,y);
      ctx.fillText(name,x,y);
      labels.push({x,y,width:w});
    }
    for (const district of urbanDistricts.values()) {
      const x = px(district.hub.x),
        y = pz(district.hub.z);
      if (scale >= 1.8 && x >= 3 && x < width - 3 && y >= 20 && y < 596) {
        ctx.strokeStyle = "#26302b";
        ctx.fillStyle = "#ece0bd";
        ctx.strokeText(district.name, x + 5, y - 7);
        ctx.fillText(district.name, x + 5, y - 7);
      }
      if(scale<=1.5){
        // Subtle block-edge colours retain the roads, terrain and route
        // marks underneath; hover shows the meaning without a huge legend.
        const zoning={
          residential:"#a0aa98", commerce:"#d2b37f", industrial:"#af9ab2", civic:"#a3b8c2", green:"#91b37c",
        };
        ctx.globalAlpha=.54;
        ctx.lineWidth=.9;
        for(const block of Object.values(district.blocks)){
          if(!block.zone)continue;
          const sx=px(block.x),sy=pz(block.z),r=district.step*.38/scale;
          if(sx+r<0||sx-r>width||sy+r<0||sy-r>600)continue;
          ctx.strokeStyle=zoning[block.zone];
          ctx.strokeRect(sx-r,sy-r,r*2,r*2);
        }
        ctx.globalAlpha=1;
      }
      const reach=(district.extent+17)/scale;
      const nearby=scale<=2.1&&x+reach>=0&&x-reach<=width&&y+reach>=0&&y-reach<=600;
      if(nearby)for(const plot of district.infill??[]){
        if(!isInfillBuilding(plot.kind))continue;
        const x=px(plot.x),y=pz(plot.z),w=plot.w/scale,d=plot.d/scale;
        if(x+w*.5<0||x-w*.5>width||y+d*.5<0||y-d*.5>600)continue;
        ctx.fillStyle=plot.kind==="shop"?"#af9b80":plot.kind==="workshop"?"#8e8677":"#a59d89";
        ctx.fillRect(x-w*.5,y-d*.5,w,d);
      }
      if(district.signature&&scale<=2.1){
        const sx=px(district.signature.x),sy=pz(district.signature.z);
        if(sx>=0&&sx<=width&&sy>=0&&sy<=600){
          ctx.fillStyle="#c6a579";
          ctx.fillRect(sx-3,sy-3,7,7);
          ctx.fillStyle="#584339";
          ctx.fillRect(sx-1,sy-1,3,3);
        }
      }
      if(scale<=1.5){
        for(const stop of district.stops??[]){
          const sx=px(stop.x),sy=pz(stop.z);
          if(sx<0||sx>width||sy<0||sy>600)continue;
          ctx.fillStyle="#a9d8d1";
          ctx.fillRect(sx-3,sy-3,7,6);
          ctx.fillStyle="#33576a";
          ctx.fillRect(sx-2,sy-2,5,3);
        }
        for(const yard of Object.values(district.yards??{})){
          const sx=px(yard.x),sy=pz(yard.z);
          if(sx<0||sx>width||sy<0||sy>600)continue;
          ctx.strokeStyle=yard.use==="garden"?"#a8c788":yard.use==="sport"?"#84bfb2":"#d6a5bd";
          ctx.strokeRect(sx-yard.wid/scale,sy-yard.dep/scale,2*yard.wid/scale,2*yard.dep/scale);
        }
      }
      for (const park of district.parks) {
        const x = px(park.x),
          y = pz(park.z),
          r = park.radius / scale;
        if (x + r < 0 || x - r > width || y + r < 0 || y - r > 600) continue;
        ctx.strokeStyle = "#71936b";
        ctx.strokeRect(x - r, y - r, r * 2, r * 2);
        if (scale < 0.95) {
          ctx.fillStyle = "#cbe0a4";
          ctx.strokeStyle = "#24352a";
          ctx.strokeText(park.name, x - r + 3, y + 4);
          ctx.fillText(park.name, x - r + 3, y + 4);
        }
      }
    }
    for (const village of villages.values()) {
      const x = px(village.camp.x),
        y = pz(village.camp.z);
      if (
        scale < 1 ||
        scale > 3 ||
        x < 3 ||
        x >= width - 3 ||
        y < 20 ||
        y >= 596
      )
        continue;
      ctx.strokeStyle = "#26302b";
      ctx.fillStyle = "#dbbb81";
      ctx.strokeText(village.name, x + 5, y - 7);
      ctx.fillText(village.name, x + 5, y - 7);
    }
    for (const s of sites) {
      if(s.compound&&!generatedCars.has(compoundDiscoveryKey(s)))continue;
      const x = px(s.x),
        y = pz(s.z),
        r = Math.max(2, (s.radius * 0.72) / scale);
      if (x < 0 || x > width || y < 0 || y > 600) continue;
      ctx.fillStyle =
        s.infrastructure
          ? infrastructureTypes[s.infrastructure].color
          : s.landmark === "office"
          ? "#aec6c6"
          : s.landmark === "base"
            ? "#b4bb8a"
            : s.landmark === "relay"
              ? "#d7a984"
              : s.kind >= 14
                ? "#bbae92"
                : s.kind === 13
                  ? "#ff7249"
                  : s.kind === 0
                    ? "#99e4ff"
                    : "#f2cd88";
      if(s.infrastructure){
        ctx.beginPath();
        ctx.moveTo(x,y-r-1);ctx.lineTo(x+r+1,y);ctx.lineTo(x,y+r+1);ctx.lineTo(x-r-1,y);
        ctx.closePath();ctx.fill();
      }else ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
      if (
        scale <= 0.6 ||
        (scale <= 1 && s.kind < 14) ||
        (scale <= 2 &&
          (s.compound || s.infrastructure || [0, 12, 13].includes(s.kind) ||
            s.landmark === "base" ||
            s.landmark === "relay"))
      ) {
        const name =
          s.name.split(" ·")[0] + (s.floors > 1 ? " " + s.floors + " эт." : "");
        const start = x + r + 3,
          w = ctx.measureText(name).width + 8;
        if (
          labels.some(
            (b) =>
              Math.abs(b.y - y) < 17 &&
              start < b.x + b.width &&
              b.x < start + w,
          )
        )
          continue;
        labels.push({ x: start, y, width: w });
        ctx.strokeStyle = "#141b1c";
        ctx.strokeText(name, x + r + 3, y + 4);
        ctx.fillText(name, x + r + 3, y + 4);
      }
    }
    for (const p of [g, world.player])
      if (p) {
        ctx.beginPath();
        ctx.arc(px(p.x), pz(p.z), 6, 0, Math.PI * 2);
        ctx.strokeStyle = "#191920";
        ctx.stroke();
        ctx.fillStyle = p === world.player ? "white" : "#ffaf15";
        ctx.fill();
      }
  }, [center, scale, width, g, m, overview, cityDay]);
  return (
    <div className="atlas" data-overview={overview}>
      <canvas
        ref={canvas}
        width={width}
        height={600}
        onWheel={(e) => !overview&&zoomScale(e.deltaY>0?2:.5)}
        onPointerDown={(e) => {
          if (overview) return;
          pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
          e.currentTarget.setPointerCapture(e.pointerId);
          if(pointers.current.size===2){
            pinch.current=pinchShape();drag.current=null;
            e.currentTarget.style.transform="";
          }else if(pointers.current.size===1)
            drag.current={id:e.pointerId,x:e.clientX,y:e.clientY};
        }}
        onPointerUp={(e)=>{
          if(!pointers.current.has(e.pointerId))return;
          pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
          if(pinch.current&&pointers.current.size===2){
            const start=pinch.current,end=pinchShape(),next=Math.max(.25,Math.min(4,scale*start.distance/end.distance));
            const k=scale*600/innerHeight,nk=next*600/innerHeight;
            focus({x:center.x+(start.x-innerWidth*.5)*k-(end.x-innerWidth*.5)*nk,
              z:center.z+(start.y-innerHeight*.5)*k-(end.y-innerHeight*.5)*nk});
            zoom(next);
          }else if(drag.current?.id===e.pointerId){
            const k=scale*600/innerHeight;
            focus({x:center.x-(e.clientX-drag.current.x)*k,z:center.z-(e.clientY-drag.current.y)*k});
          }
          resetGesture();
        }}
        onPointerCancel={resetGesture}
        onLostPointerCapture={(e)=>{if(pointers.current.has(e.pointerId))resetGesture();}}
        onPointerMove={(e) => {
          if (overview) return;
          if(pointers.current.has(e.pointerId))pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
          if(pinch.current&&pointers.current.size===2){
            const start=pinch.current,end=pinchShape();
            const r=Math.max(.25,Math.min(4,end.distance/start.distance));
            e.currentTarget.style.transform=`translate(${end.x-start.x+(start.x-innerWidth*.5)*(1-r)}px,${end.y-start.y+(start.y-innerHeight*.5)*(1-r)}px) scale(${r})`;
            return;
          }
          if (drag.current?.id===e.pointerId) {
            e.currentTarget.style.transform=`translate(${e.clientX-drag.current.x}px,${e.clientY-drag.current.y}px)`;
            return;
          }
          const pos = {
            x: center.x + (e.clientX / innerWidth - 0.5) * width * scale,
            z: center.z + (e.clientY / innerHeight - 0.5) * 600 * scale,
          };
          const district = townDistrictAt(pos.x, pos.z);
          if(district?.signature&&dist(pos,district.signature)<9&&scale<=2.1){
            setLabel(district.name+" · "+district.identity.label);return;
          }
          const stop=district?.stops?.find(s=>dist(s,pos)<5.4&&scale<=1.5);
          const yard=Object.values(district?.yards??{}).find(y=>Math.abs(pos.x-y.x)<y.wid&&Math.abs(pos.z-y.z)<y.dep);
          if(stop){setLabel("Остановка «"+stop.name+"» · Маршрут № "+stop.route);return;}
          if(yard){setLabel(yard.name+" · "+district?.name);return;}
          const park = district && cityPark(district, pos.x, pos.z);
          if (park) {
            setLabel(park.name + " · " + district.name);
            return;
          }
          const s = sites.reduce<(typeof sites)[number] | undefined>(
            (a, b) => b.compound&&!generatedCars.has(compoundDiscoveryKey(b))?a:(!a || dist(b, pos) < dist(a, pos) ? b : a),
            undefined,
          );
          const block=district&&cityBlockAt(district,pos.x,pos.z);
          const zones={residential:"Жилой квартал",commerce:"Торговый квартал",
            industrial:"Промышленная окраина",civic:"Общественный квартал",green:"Зелёный квартал"};
          setLabel(
            s && dist(s, pos) < Math.max(12, scale * 7)
              ? s.name +
                  " · " +
                  s.floors +
                  " эт. · " +
                  Math.round(dist(world.player, s)) +
                  " м"
              : block?.zone&&district&&scale<=1.5?zones[block.zone]+" · "+district.name:
                "X " + Math.round(pos.x) + "　Z " + Math.round(pos.z),
          );
        }}
      />
      <header>
        {overview
          ? cityDay
            ? "ГОРОДСКАЯ СМЕНА · " +
              formatDistance(cityDay.meters) +
              " по улицам"
            : "ЭКСПЕДИЦИЯ · " +
              formatDistance(expedition.at(-1)?.cumulative ?? 0) +
              " · 3 главы"
          : "↑ С　 СЕВЕРОРЕЧЬЕ　 /　" +
            world.seed +
            "　 ·　" +
            Math.round(600 * scale) +
            " м по вертикали"}
      </header>
      {m && <aside className="atlas-route-info" aria-label="Дорога до поста">
        <strong>ДО ПОСТА ПО МАРШРУТУ · {formatDistance(remaining)}</strong>
        <span>Следующее действие: {g?.place??m.place}</span>
        {minimum!==undefined&&<span className={liters<minimum?"atlas-fuel-warning":""}>
          Бак: {liters.toFixed(1)} л · рекомендуемый запас ≈ {minimum.toFixed(1)} л
          {liters<minimum?" · нужна дозаправка":""}
        </span>}
        {station&&<button type="button" onClick={()=>{setOverview(false);focus(station);zoom(1);}}>
          Ближайшая отмеченная АЗС · {formatDistance(dist(station,world.player))}
        </button>}
      </aside>}
      <footer>
        <span>
          {overview
            ? cityDay
              ? "Золотая линия — текущий перегон · зелёная — пройденные"
              : chapters.map((c) => c.title).join(" · ")
            : label}
        </span>
        <button
          onClick={() => {
            setOverview(false);
            focus({ ...world.player });
          }}
        >
          Я
        </button>
        <button
          onClick={() => {
            setOverview(false);
            const tower = sites
              .filter((s) => s.kind >= 14)
              .reduce<(typeof sites)[number] | undefined>(
                (a, b) =>
                  !a || dist(world.player, b) < dist(world.player, a) ? b : a,
                undefined,
              );
            focus(tower ?? world.player);
            zoom(1);
          }}
        >
          Город
        </button>
        {g && (
          <button
            onClick={() => {
              setOverview(false);
              focus(g);
            }}
          >
            Цель
          </button>
        )}
        {!world.survival && (
          <button onClick={() => setOverview((v) => !v)}>
            {overview ? "Местность" : "Маршрут"}
          </button>
        )}
        {!overview&&<>
          <button aria-label="Приблизить карту" onClick={()=>zoomScale(.5)}>+</button>
          <button aria-label="Отдалить карту" onClick={()=>zoomScale(2)}>−</button>
        </>}
        <button aria-label="Закрыть карту" onClick={resumeGame}>M　 Закрыть</button>
      </footer>
    </div>
  );
}
