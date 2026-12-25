import {shaderWarmupStats} from "../engine/shaderWarmup";
import {worldStreamStats} from "../engine/world";
import {walkModeLabel,toggleCursorWalking} from "../systems/walkControls";
import packageInfo from "../../package.json";
import { graphicsLabels, parseGraphicsPreset, type GraphicsPreset } from "../config/graphicsPresets";
import { rendererLabel, toggleRenderer } from "../engine/frame";
import {ambientOcclusionEnabled,toggleAmbientOcclusion} from "../engine/contactShade";
import {filmGrainEnabled,toggleFilmGrain} from "../engine/filmGrain";
import { useState } from "react";
import {readMobileDevice} from "../config/mobile";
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
import { saved, exportSave, importSave, lastCheckpoint, restoreCheckpoint } from "../systems/save";
import { world } from "../engine/state";
import { scene, graphics, graphicsPreset, graphicsDiagnostics } from "../engine/render";
const back: Action = ["Назад", () => {}];
function currentQuality(){try{return parseGraphicsPreset(localStorage.getItem("ds.quality"));}catch{return graphicsPreset;}}
function qualityMenu(){
  const actual=graphicsLabels[graphics.active];
  show("Качество графики",
    "Активное качество: "+actual+". Авто выбирает лёгкий профиль на телефонах, сбалансированный на ПК, снижает разрешение при устойчивых задержках; высокое доступно вручную. Низкое уменьшает плотность геометрии, тени и разрешение; среднее сохраняет детали с меньшей картой теней; высокое использует полную детализацию; явный выбор высокого включает экранное рассеивание кожи при поддержке GPU. Выбранный профиль применяется при следующем запуске.",
    (["auto","low","medium","high"] as GraphicsPreset[]).map((preset):Action=>[
      graphicsLabels[preset]+(currentQuality()===preset?" · выбрано":""),
      ()=>{
        try {localStorage.setItem("ds.quality",preset);}catch{}
        show("Качество сохранено","Настройки будут действовать после перезапуска. В режиме выживания текущий сеанс не сохраняется.",
          [...(!world.survival?[["Перезапустить игру",()=>location.reload()] as Action]:[]),
            ["Вернуться к настройкам",settings]]);
      },
    ]).concat([["Назад",settings]]));
}
function diagnostics(){
  const d=graphicsDiagnostics(),shader=shaderWarmupStats(),stream=worldStreamStats();
  show("Диагностика производительности",
    (d.frames?("Последние "+d.frames+" кадров: "+d.fps.toFixed(1)+" FPS; среднее "+d.meanMs.toFixed(1)+" мс; p95 "+d.p95Ms.toFixed(1)+" мс."):
      "Показатели появятся после игровой сцены, когда накопится 50 кадров.")+
    "\nПрофиль: "+graphicsLabels[d.preset]+". Внутреннее разрешение "+d.width+"×"+d.height+" ("+Math.round(d.scale*100)+"%)."+
    (d.software?"\nПрограммный WebGL. Высокое качество может быть медленным.":"")+
    (d.terrainWorker.requested?"\nФоновая подгрузка: "+d.terrainWorker.consumed+" готовых, "+d.terrainWorker.pending+" в очереди; отклонено "+d.terrainWorker.rejected+".":"")+
    (shader?"\nШейдеры подготовлены: "+shader.completed+"/"+shader.total+(shader.failed?", не готовы: "+shader.failed:"")+".":"")+
    (stream.speculativeLoads||stream.collisionLoads?"\nЧанки заранее: "+stream.speculativeLoads+"; максимум обновления коллизий при переходе "+stream.boundaryPeak.toFixed(1)+" мс.":""),
    [["Назад",settings]]);
}
function settings() {
  show("Настройки", "Звук, тени, AO и режим рендера применяются сразу. Профиль качества — после перезапуска.", [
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
    ["Режим рендера · "+rendererLabel(),()=>{
      toggleRenderer();
      settings();
    }],
    ["AO (контактный объём) · "+(ambientOcclusionEnabled()?"вкл":"выкл"),()=>{toggleAmbientOcclusion();settings();}],
    ["Плёночное зерно · "+(filmGrainEnabled()?"вкл":"выкл"),()=>{toggleFilmGrain();settings();}],
    ["Ходьба · "+walkModeLabel(),()=>{toggleCursorWalking();settings();}],
    ["Качество · "+graphicsLabels[currentQuality()],qualityMenu],
    ["Диагностика FPS",diagnostics],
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
    (readMobileDevice()?"Сенсорное управление: левый круг — движение / руль и газ. Нажмите на местность для прицела, удерживайте и тяните кнопку огня для наведения. Справа — действия, цель и перезарядка; «Ещё» — оружие, экипировка и топливо. Карта, журнал и пауза доступны отдельными кнопками.\n\n":"")+"Ходьба: W к курсору, S назад, A влево и D вправо по экрану. Режим можно изменить в настройках. В машине WASD — обычное управление.\nShift  Бег      Пробел  Ручник\nМышь   Прицел   ЛКМ     Огонь\n1–6    Оружие   R       Перезарядка\nE      Машина   F       Аптечка\nQ      Связь    J       Журнал\nI      Рюкзак   V       Удар\nC      Тихий шаг     M   Карта\nE      Дверь, ящик, спутник\nЛестница: двигайтесь вдоль пролёта\nP      Погода   Esc     Пауза\nU      Фонарик (или кнопка на HUD)\n\nПодсказка показывает направление, а на мини-карте есть тонкий круг цели. Красные точки — заражённые, синие — машины.",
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
  const checkpoint=(!paused||!world.survival)?lastCheckpoint(paused?world.seed:saved?.seed??null):undefined;
  const openCheckpoint=()=>checkpoint&&show("Контрольная точка",
    checkpoint.title+"\nЭтот снимок заменит обычное сохранение только при подтверждении. Более поздние решения и предметы будут отменены.",[
      ["Восстановить",()=>{void restoreCheckpoint(checkpoint.seed)}],back
    ]);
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
        {checkpoint&&<button id="checkpoint" onClick={openCheckpoint}>
          <Play /> КОНТРОЛЬНАЯ ТОЧКА
        </button>}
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
        <span>ALPHA　/　{packageInfo.version}</span>
      </div>
    </div>
  );
}
