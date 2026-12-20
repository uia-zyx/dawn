import { useEffect, useRef, useState } from "react";
import { world } from "../engine/state";
import { roads, sites, terrain } from "../engine/region";
import { goal } from "../systems/radio";
import { dist } from "../engine/math";
import { resumeGame } from "../systems/session";
export function Atlas() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [label, setLabel] = useState("Наведите на объект");
  const ox = world.player.x,
    oz = world.player.z;
  const px = (v: number) => 300 + (v - ox) / 2;
  const pz = (v: number) => 300 + (v - oz) / 2;
  useEffect(() => {
    const ctx = canvas.current!.getContext("2d")!;
    for (let i = 0; i < 600; i += 2)
      for (let j = 0; j < 600; j += 2) {
        const t = terrain(i * 2 - 600 + ox, j * 2 - 600 + oz);
        ctx.fillStyle =
          t.edge < 0
            ? "#37748c"
            : t.wet
              ? "#556947"
              : t.h > 10
                ? "#dcd7c4"
                : t.h > 5
                  ? "#887e6b"
                  : t.forest > 0.12
                    ? "#283f35"
                    : "#48563c";
        ctx.fillRect(i, j, 2, 2);
      }
    ctx.fillStyle = "#beac82";
    for (const p of roads) ctx.fillRect(px(p.x), pz(p.z), 1.6, 1.6);
    for (const p of sites) {
      ctx.fillStyle = p.kind === 0 ? "#8edcf4" : "#e0cba6";
      ctx.fillRect(px(p.x) - 2, pz(p.z) - 2, 5, 5);
    }
    for (const p of [goal(), world.player])
      if (p) {
        ctx.beginPath();
        ctx.arc(px(p.x), pz(p.z), 6, 0, Math.PI * 2);
        ctx.strokeStyle = "#191920";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = p === world.player ? "white" : "#ffaf15";
        ctx.fill();
      }
  }, []);
  return (
    <div className="atlas">
      <header>СЕВЕРОРЕЧЬЕ　 /　 {world.seed}　 ↑ С</header>
      <canvas
        ref={canvas}
        width={600}
        height={600}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const pos = {
            x: ((e.clientX - r.left) / r.width) * 1200 - 600 + ox,
            z: ((e.clientY - r.top) / r.height) * 1200 - 600 + oz,
          };
          const p = sites.reduce((a, b) =>
            dist(a, pos) < dist(b, pos) ? a : b,
          );
          setLabel(
            dist(p, pos) < 18
              ? p.name + " · " + Math.round(dist(world.player, p)) + " м"
              : "X " + Math.round(pos.x) + "　Z " + Math.round(pos.z),
          );
        }}
      />
      <div>{label}</div>
      <button onClick={resumeGame}>M　 Закрыть карту</button>
    </div>
  );
}
