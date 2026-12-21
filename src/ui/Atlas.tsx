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
} from "../engine/region";
import { goal } from "../systems/radio";
import { dist } from "../engine/math";
import { resumeGame } from "../systems/session";

export function Atlas() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [center, focus] = useState({ x: world.player.x, z: world.player.z });
  const [scale, zoom] = useState(1);
  const [overview, setOverview] = useState(false);
  const [label, setLabel] = useState(
    "Перетаскивайте карту мышью · колесо меняет масштаб",
  );
  const [width, resize] = useState(() =>
    Math.round((600 * innerWidth) / innerHeight),
  );
  const drag = useRef<{ x: number; y: number } | null>(null);
  const g = goal(),
    m = mission();
  useEffect(() => {
    const change = () => resize(Math.round((600 * innerWidth) / innerHeight));
    addEventListener("resize", change);
    return () => removeEventListener("resize", change);
  }, []);
  useEffect(() => {
    const ctx = canvas.current!.getContext("2d")!;
    const colors = ["#9ddfc2", "#a4d5fb", "#ffc481"];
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
    for (let i = 0; i < width; i += 3)
      for (let j = 0; j < 600; j += 3) {
        const t = terrain(left + i * scale, top + j * scale);
        ctx.fillStyle =
          t.edge < 0
            ? "#3e8294"
            : t.wet
              ? "#596846"
              : t.h > 10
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
    if (m) {
      ctx.strokeStyle = "#79d9ee";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      for (const [i, p] of m.trail.entries())
        if (i) ctx.lineTo(px(p.x), pz(p.z));
        else ctx.moveTo(px(p.x), pz(p.z));
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.font = "bold 12px monospace";
    ctx.lineWidth = 3;
    const labels: { x: number; y: number; width: number }[] = [];
    for (const s of sites) {
      const x = px(s.x),
        y = pz(s.z),
        r = Math.max(2, (s.radius * 0.72) / scale);
      if (x < 0 || x > width || y < 0 || y > 600) continue;
      ctx.fillStyle =
        s.kind >= 14
          ? "#bbae92"
          : s.kind === 13
            ? "#ff7249"
            : s.kind === 0
              ? "#99e4ff"
              : "#f2cd88";
      ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
      if (
        scale <= 0.6 ||
        (scale <= 1 && s.kind < 14) ||
        (scale <= 2 && [0, 12, 13].includes(s.kind))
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
  }, [center, scale, width, g, m, overview]);
  return (
    <div className="atlas" data-overview={overview}>
      <canvas
        ref={canvas}
        width={width}
        height={600}
        onWheel={(e) =>
          !overview &&
          zoom((v) => Math.max(0.25, Math.min(4, v * (e.deltaY > 0 ? 2 : 0.5))))
        }
        onPointerDown={(e) => {
          if (overview) return;
          drag.current = { x: e.clientX, y: e.clientY };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerUp={(e) => {
          if (!drag.current) return;
          const k = (scale * 600) / innerHeight;
          focus({
            x: center.x - (e.clientX - drag.current.x) * k,
            z: center.z - (e.clientY - drag.current.y) * k,
          });
          drag.current = null;
          e.currentTarget.style.transform = "";
        }}
        onPointerMove={(e) => {
          if (overview) return;
          if (drag.current) {
            e.currentTarget.style.transform =
              "translate(" +
              (e.clientX - drag.current.x) +
              "px," +
              (e.clientY - drag.current.y) +
              "px)";
            return;
          }
          const pos = {
            x: center.x + (e.clientX / innerWidth - 0.5) * width * scale,
            z: center.z + (e.clientY / innerHeight - 0.5) * 600 * scale,
          };
          const s = sites.reduce<(typeof sites)[number] | undefined>(
            (a, b) => (!a || dist(b, pos) < dist(a, pos) ? b : a),
            undefined,
          );
          setLabel(
            s && dist(s, pos) < Math.max(12, scale * 7)
              ? s.name +
                  " · " +
                  s.floors +
                  " эт. · " +
                  Math.round(dist(world.player, s)) +
                  " м"
              : "X " + Math.round(pos.x) + "　Z " + Math.round(pos.z),
          );
        }}
      />
      <header>
        {overview
          ? "ЭКСПЕДИЦИЯ · " +
            formatDistance(expedition.at(-1)?.cumulative ?? 0) +
            " · 3 главы"
          : "↑ С　 СЕВЕРОРЕЧЬЕ　 /　" +
            world.seed +
            "　 ·　" +
            Math.round(600 * scale) +
            " м по вертикали"}
      </header>
      <footer>
        <span>
          {overview ? chapters.map((c) => c.title).join(" · ") : label}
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
        <button onClick={resumeGame}>M　 Закрыть</button>
      </footer>
    </div>
  );
}
