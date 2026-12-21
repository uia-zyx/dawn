import { rendererLabel, toggleRenderer } from "../engine/frame";
import { useState } from "react";
import {
  Compass,
  Keyboard,
  Play,
  SlidersHorizontal,
  Plus,
  LogOut,
} from "lucide-react";
import { useUI, show, type Action } from "./store";
import { launch, resumeGame } from "../systems/session";
import { goal } from "../systems/radio";
import { saved, exportSave, importSave } from "../systems/save";
import { world } from "../engine/state";
import { scene } from "../engine/render";
const back: Action = ["Назад", () => {}];
function settings() {
  show("Настройки", "Изменения применяются сразу.", [
    [
      "Звук  ·  " + (world.muted ? "выкл" : "вкл"),
      () => {
        world.muted = !world.muted;
        try {
          localStorage.setItem("ds.mute", String(world.muted));
        } catch {}
        settings();
      },
    ],
    [
      "Тени  ·  " + (world.shadows ? "вкл" : "выкл"),
      () => {
        scene.shadowsEnabled = world.shadows = !world.shadows;
        try {
          localStorage.setItem("ds.shadows", String(world.shadows));
        } catch {}
        settings();
      },
    ],
    ["Графика · "+rendererLabel(),()=>{
      toggleRenderer();
      settings();
    }],
    ...(saved || (world.state === "paused" && !world.survival)
      ? [["Экспорт сохранения", exportSave] as Action]
      : []),
    ["Импорт сохранения", importSave],
    back,
  ]);
}
function help() {
  show(
    "Управление",
    "WASD   Ходьба или управление машиной\nShift  Бег      Пробел  Ручник\nМышь   Прицел   ЛКМ     Огонь\n1–6    Оружие   R       Перезарядка\nE      Машина   F       Аптечка\nQ      Связь    J       Журнал\nI      Рюкзак   V       Удар\nC      Тихий шаг     M   Карта\nE      Дверь, ящик, спутник\nW / S  Подъём и спуск по лестнице\nP      Погода   Esc     Пауза\n\nЖёлтый ромб ведёт к цели. Красные точки — заражённые, синие — машины.",
    [
      [
        "Назначить клавиши",
        () =>
          show(
            "Клавиши",
            "Выберите действие и нажмите букву, стрелку, левый Shift или пробел.",
            [back],
            "keys",
          ),
      ],
      back,
    ],
  );
}
export function Menu() {
  const [seed, setSeed] = useState(
    () =>
      saved?.seed ||
      localStorage.getItem("ds.seed") ||
      crypto.getRandomValues(new Uint32Array(1))[0].toString(36),
  );
  const start = () => {
    world.seed = seed.trim() || "dawn";
    launch(false);
  };
  const paused = useUI((s) => s.paused);
  const menu = useUI((s) => s.menu);
  if (!menu) return null;
  return (
    <div id="menu">
      <div className="top">
        <span id="radio">
          <svg viewBox="0 0 64 28">
            <path
              d="M0 14H9l3-6 4 13 4-18 4 22 5-15 4 8 4-12 5 17 4-14 3 8 4-3h11"
              stroke="currentColor"
              fill="none"
              strokeWidth="2.5"
            />
          </svg>{" "}
          87.6 МГц
        </span>
        <span>СЕВЕРОРЕЧЕНСКИЙ КРАЙ</span>
      </div>
      <div id="menuBox">
        <h1>
          DEAD<span>SIGNAL</span>
        </h1>
        <div className="subtitle">МЁРТВЫЙ ЭФИР</div>
        <button
          id="start"
          onClick={() =>
            paused ? resumeGame() : saved ? launch(true) : start()
          }
        >
          <Play fill="currentColor" />
          {paused || saved ? "ПРОДОЛЖИТЬ" : "НОВАЯ ИГРА"}
        </button>
        {!paused && (
          <label className="seed">
            СИД НОВОЙ ИГРЫ
            <input
              maxLength={40}
              value={seed}
              onChange={(e) => setSeed(e.target.value)}
            />
          </label>
        )}
        {saved && !paused && (
          <button
            id="new"
            onClick={() =>
              show("Новая игра", "Заменить текущее сохранение?", [
                ["Начать заново", start],
                back,
              ])
            }
          >
            <Plus />
            НОВАЯ ИГРА
          </button>
        )}
        <button
          id="free"
          onClick={() =>
            paused
              ? location.reload()
              : show(
                  "Выживание",
                  "Свободная игра без автосохранения.",
                  [["Начать", () => launch(false, true)], back],
                  true,
                )
          }
        >
          {paused ? (
            <>
              <LogOut />
              ГЛАВНОЕ МЕНЮ
            </>
          ) : (
            <>
              <Compass />
              ВЫЖИВАНИЕ
            </>
          )}
        </button>
        <button id="help" onClick={help}>
          <Keyboard />
          УПРАВЛЕНИЕ
        </button>
        <button id="settings" onClick={settings}>
          <SlidersHorizontal />
          НАСТРОЙКИ
        </button>
      </div>
      <div className="bottom">
        <span>
          {paused
            ? "ПАУЗА / " + (goal()?.title || world.ending || "ВЫЖИВАНИЕ")
            : "РЕКОРД　/　" + String(world.record).padStart(3, "0")}
        </span>
        <span>ALPHA　/　0.5.0</span>
      </div>
    </div>
  );
}
