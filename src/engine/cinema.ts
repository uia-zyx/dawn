import { drawRain } from "./rainVisual";
import { clearFireVisuals } from "./fireVisual";
import {
  campWard,
  ferryFrame,
  openingCrash,
  radioFrame,
} from "../config/filmBlocking";
import { drawFrame, armFrameCheck, canAdvanceFrame } from "./frame";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { sequence, type Shot } from "../config/film";
import { cinematicDuration } from "../config/filmTiming";
import {drawWardPatient} from "./wardPatient";
import { world as w } from "./state";
import { useUI } from "../ui/store";
import { scene, structures, dynamic, camera, lowPower } from "./render";
import {
  enterFilmLight,
  filmAltitude as altitude,
  filmLight,
} from "./filmLight";
import { drawPerson, localBox, type FilmGesture } from "./models";
import { keys } from "../systems/input";
import { suspendGameplayLights } from "./lighting";
import { noise, sound, tone } from "../systems/audio";

const target = new Vector3();
let restoreLight: () => void;
let lens: FreeCamera,
  shots: Shot[] = [],
  index = 0,
  time = 0,
  shotDuration = 6,
  paused = false,
  beat = -1;
let done: () => void;
let cues = 0;
let filmLast=0;
let progressSecond=-1;
export function playFilm(chapter: number, after: () => void) {
  shots = sequence(chapter, w.choices, w.ending);
  lens ??= new FreeCamera("film", Vector3.Zero(), scene);
  lens.minZ = 0.08;
  lens.maxZ = 130;
  lens.fov = 0.76;
  scene.activeCamera = lens;
  armFrameCheck();
  const restoreGameplay = suspendGameplayLights();
  const restoreStage = enterFilmLight(w.shadows);
  restoreLight = () => {
    restoreStage();
    restoreGameplay();
  };
  done = after;
  w.state = "film";
  w.mouseDown = w.queuedShot = false;
  for (const k in keys) keys[k] = false;
  paused = false;
  index = -1;
  nextShot();
}
export function previousShot() {
  if (w.state !== "film" || index <= 0) return;
  index -= 2;
  nextShot();
}
export function toggleFilmPause() {
  const film = useUI.getState().film;
  if (w.state !== "film" || !film) return;
  paused = !paused;
  filmLast=performance.now();
  useUI.setState({ film: { ...film, paused } });
}
export function nextShot(skip = false) {
  if (w.state !== "film") return;
  time = 0;
  filmLast=performance.now();
  progressSecond=-1;
  beat = -1;
  cues = 0;
  const overlay=document.getElementById("film");
  overlay?.removeAttribute("data-blackout");
  overlay?.style.setProperty("--film-progress","0");
  index++;
  if (!skip && shots[index]) {
    armFrameCheck();
    const [, heading, subtitle] = shots[index];
    shotDuration = cinematicDuration(shots[index][0],subtitle);
    useUI.setState({
      film: { heading, subtitle, index, total: shots.length, paused, remaining:Math.ceil(shotDuration) },
    });
    return;
  }
  dynamic.offset = 0;
  scene.activeCamera = camera;
  armFrameCheck();
  restoreLight();
  useUI.setState({ film: undefined });
  done();
}
function score() {
  if (shots[index]?.[0] === "crash") return;
  const pulse = Math.floor(time / 0.75);
  if (pulse === beat) return;
  beat = pulse;
  const audio = w.audio;
  if (!audio || w.muted) return;
  // Shared master, softer cinematic motif and a sustained low harmonic layer.
  const f=[146.83,220,293.66,349.23,329.63,220,196,110][(pulse+index*2)%8];
  tone(f,1.58,.088,"triangle",f,"music",pulse%2?.24:-.24,undefined,.10);
  if(pulse%4===0)tone(f*.5,2.95,.072,"sine",f*.5,"music",0,undefined,.32);
  if (!pulse) {
    noise(0.7, 0.04);
    sound(72, 1.8, 0.08, "sine");
  }
}
export function filmFrame(dt: number) {
  drawRain();
  clearFireVisuals();
  // Do not spend the dialogue while the first shader variants are linking.
  // Time follows the clock, not the number of frames. Bound tab/resume gaps.
  const now=performance.now();
  const elapsed=filmLast?Math.min(.5,Math.max(0,(now-filmLast)/1000)):dt;
  filmLast=now;
  if (!paused && !document.hidden && canAdvanceFrame()) time += elapsed;
  const remaining=Math.max(0,Math.ceil(shotDuration-time));
  if(remaining!==progressSecond){
    progressSecond=remaining;
    const card=useUI.getState().film;
    if(card)useUI.setState({film:{...card,remaining}});
  }
  document.getElementById("film")?.style.setProperty("--film-progress",Math.min(1,time/shotDuration).toFixed(4));
  if (time >= shotDuration) {
    nextShot();
    return;
  }
  if (!paused) score();
  const progress = time / shotDuration;
  const [set, heading, subtitle] = shots[index],
    reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches,
    u = reducedMotion ? 0.4 : progress ** 2 * (3 - 2 * progress);
  const ward = set === "ward",
    receiver = set === "receiver",
    lab = set === "lab" || ward || receiver,
    dawn = set === "dawn" || set === "bus",
    train = set === "train";
  const pan = (
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    c: number,
  ) => {
    lens.position.set(x, altitude + y, z);
    lens.setTarget(target.set(a, altitude + b, c));
  };
  filmLight(set, time, reducedMotion);
  // Keep the landscape in frame on phones without changing the gameplay camera.
  lens.fov =
    innerWidth / innerHeight < 1 ? 1.03 : ward || receiver ? 0.67 : 0.76;
  structures.mesh.setEnabled(false);
  dynamic.begin();
  dynamic.offset = altitude;
  const box = dynamic.box.bind(dynamic);
  const actor = (
    x: number,
    z: number,
    angle: number,
    kind: string,
    run = false,
    outfit = 7,
    medic = false,
    gesture?:FilmGesture,
  ) => {
    const person = {
      x,
      z,
      angle,
      hp: 100,
      type: kind,
      step: (reducedMotion ? 0 : time) * 9 + x,
      moving: run,
      outfit,
      filmGesture:gesture,
      ...(medic?{headwear:0xc3b89f,visualCoat:0xc9c5ac}:{}),
    };
    drawPerson(person, kind === "infected");
    if (kind === "civilian") {
      if (medic) {
        localBox(person, -0.48, 0.92, 0.08, 0.045, 0.18, 0.19, 0xc3c4b1);
        localBox(person, -0.507, 0.92, 0.08, 0.015, 0.145, 0.043, 0x943e36);
        localBox(person, -0.508, 0.92, 0.08, 0.015, 0.046, 0.146, 0x943e36);
      }
    }
  };
  box(0, -0.17, -10, 100, 0.32, 100, lab ? 0x343f45 : 0x474947);
  if (lab) {
    for (let x = -6; x <= 6; x++) box(x, 0.003, 0, 0.018, 0.012, 12, 0x232e34);
    for (let z = -4; z <= 6; z++) box(0, 0.003, z, 12, 0.012, 0.018, 0x232e34);
  }
  if (set === "crash") {
    const shot = openingCrash(progress, reducedMotion);
    if (!paused) {
      if (!(cues & 16)) {
        cues |= 16;
        noise(1.7, 0.042);
      }
      if (shot.horn && !(cues & 1)) {
        cues |= 1;
        sound(262, 0.36, 0.075, "triangle");
        sound(349, 0.39, 0.05, "triangle");
      }
      if (shot.braking && !(cues & 8)) {
        cues |= 8;
        noise(1.46, 0.1);
        sound(1080, 1.24, 0.034, "triangle");
      }
      if (shot.contact && !(cues & 2)) {
        cues |= 2;
        noise(0.52, 0.13);
        sound(81, 0.82, 0.12, "sine");
      }
      if (shot.aftermath && !(cues & 32)) {
        cues |= 32;
        noise(1.7, 0.043);
        sound(134, 0.61, 0.043, "triangle");
      }
    }
    const card = document.getElementById("film");
    if (card && card.hasAttribute("data-blackout") !== shot.blackout)
      card.toggleAttribute("data-blackout", shot.blackout);
    const film = useUI.getState().film;
    const caption = reducedMotion
      ? subtitle
      : shot.aftermath
        ? "[Глохнет двигатель. Шум дождя.]"
        : shot.contact
          ? "[Глухой удар.]"
          : shot.braking
            ? "[Визг тормозов.]"
            : shot.horn
              ? "[Гудок.]"
              : "Вечер того же дня. Ты идёшь из офиса домой.";
    if (film && film.subtitle !== caption)
      useUI.setState({ film: { ...film, subtitle: caption } });
    const [cameraX, cameraY, cameraZ, targetX, targetY, targetZ] = shot.camera;
    pan(cameraX, cameraY, cameraZ, targetX, targetY, targetZ);
    box(0, 0.01, 0, 45, 0.04, 6.1, 0x353942);
    for (let i = -4; i <= 4; i++) {
      box(0, 0.047, i * 0.6, 1.52, 0.012, 0.29, 0xe6ddbd);
      if (i) box(i * 2.9, 0.05, 0, 0.96, 0.019, 0.075, 0xb6ac93);
    }
    for (const side of [-1, 1]) {
      box(0, 0.14, side * 3.47, 47, 0.28, 0.97, 0x777e78);
      box(0, 0.26, side * 4.29, 47, 0.18, 1.25, 0x6a6f6b);
      // Keep the near sidewalk open so the camera never sits behind a façade.
      if (side < 0)
        for (let j = -4; j <= 4; j++) {
          const a = j * 3.65,
            base = side * 8.4;
          const height = 5.1 + (j % 3 === 0 ? 1.9 : 0);
          box(
            a,
            height * 0.5,
            base,
            3.54,
            height,
            4.7,
            j % 2 ? 0x667376 : 0x535e66,
          );
          box(a, height - 0.09, base, 3.68, 0.22, 4.82, 0x3c474a);
          for (let l = 0; l < 3; l++)
            for (const shift of [-0.79, 0.79]) {
              box(
                a + shift,
                1.1 + l * 1.52,
                side * 6.02,
                1.08,
                0.88,
                0.07,
                l === 0 ? 0xc2a575 : 0x769293,
              );
              box(
                a + shift,
                1.12 + l * 1.52,
                side * 5.976,
                0.037,
                0.88,
                0.029,
                0x4a514f,
              );
              box(
                a + shift,
                0.64 + l * 1.52,
                side * 5.91,
                1.16,
                0.06,
                0.12,
                0xa39a84,
              );
            }
          if (j % 2 === 0) box(a, 0.76, side * 5.97, 0.6, 1.49, 0.08, 0x494c45);
        }
      for (const a of [-8, 5.6]) {
        box(a, 1.79, side * 3.91, 0.115, 3.45, 0.115, 0x555c57);
        box(a, 3.47, side * 3.71, 0.19, 0.09, 0.55, 0x555c57);
        box(a, 3.41, side * 3.47, 0.31, 0.095, 0.37, 0xf6dbaa);
      }
    }
    // Position each van part in its local frame, so all four wheels and the lights
    // pivot with the body through the slide rather than drifting out of it.
    const van = { x: shot.vanX, z: shot.vanZ, angle: shot.vanYaw };
    const part = (
      x: number,
      y: number,
      z: number,
      width: number,
      h: number,
      d: number,
      color: number,
    ) => localBox(van, x, y, z, width, h, d, color);
    part(0, 0.31, 0, 4.93, 0.19, 2.13, 0x272f32);
    part(0, 0.82, 0, 4.95, 1.07, 2.09, 0xc3d0c8);
    part(-0.49, 1.53, 0, 3.67, 0.88, 2.02, 0xc2d0c8);
    part(-0.48, 1.98, 0, 3.57, 0.14, 2.06, 0xa6b8b2);
    part(1.14, 1.55, 0.035, 0.89, 0.53, 1.98, 0x3f5152);
    part(2.42, 0.74, 0, 0.13, 0.59, 1.98, shot.aftermath ? 0x394040 : 0x646e6a);
    for (const side of [-1, 1]) {
      part(2.53, 0.81, side * 0.66, 0.08, 0.23, 0.42, 0xffdb9c);
      part(
        -2.5,
        0.84,
        side * 0.74,
        0.08,
        0.28,
        0.23,
        shot.hazardOn ? 0xffac37 : shot.brakeLights ? 0xff532e : 0xba442e,
      );
      part(1.13, 1.52, side * 1.025, 0.93, 0.49, 0.045, 0x284243);
      part(1.09, 1.07, side * 1.055, 0.26, 0.058, 0.05, 0x626e64);
      part(1.93, 1.28, side * 1.13, 0.16, 0.13, 0.18, 0x42474a);
      for (const wheel of [-1.57, 1.38]) {
        part(wheel, 0.39, side * 0.97, 0.82, 0.77, 0.24, 0x1d2425);
        part(wheel, 0.39, side * 1.12, 0.39, 0.39, 0.042, 0x646e6a);
      }
    }
    if (shot.braking) {
      for (let i = 0; i < 16; i++) {
        const s = i / 16,
          x = -6.3 + s * 5.3;
        if (x > shot.vanX - 0.55) break;
        for (const side of [-1, 1])
          box(
            x,
            0.036,
            side * 0.86 + s * s * 0.43,
            0.36,
            0.008,
            0.095,
            0x22262b,
            -s * 0.18,
          );
      }
    }
    if (shot.aftermath) {
      // The bag and lane, not the injured body, carry the aftermath.
      box(0.37, 0.13, 2.05, 0.58, 0.22, 0.35, 0x834f37, 0.42);
      box(0.37, 0.248, 2.05, 0.58, 0.038, 0.31, 0xa06c41, 0.42);
      box(0.78, 0.053, 2.44, 0.31, 0.016, 0.24, 0xc7c4a8, -0.36);
      box(0.46, 0.054, 2.56, 0.26, 0.014, 0.19, 0x9ea8a1, 0.5);
    } else {
      actor(
        0.15,
        shot.pedestrianZ,
        shot.pedestrianYaw,
        "civilian",
        shot.walking,
        7,
      );
      const bag = { x: 0.15, z: shot.pedestrianZ, angle: shot.pedestrianYaw };
      localBox(bag, -0.42, 0.7, -0.04, 0.34, 0.4, 0.21, 0x875437);
      localBox(bag, -0.42, 0.914, -0.04, 0.3, 0.04, 0.23, 0xa86c43);
    }
    for (let i = 0; i < 25; i++) {
      const px = 9.2 * Math.sin(i * 35.17),
        pz = 2.72 * Math.cos(i * 15.07);
      if (Math.abs(px) < 1.0) continue;
      box(
        px,
        0.034,
        pz,
        0.13 + (i % 7) * 0.13,
        0.007,
        0.06 + (i % 3) * 0.05,
        i % 4 ? 0x495661 : 0x77756a,
        0.06,
      );
    }
    box(1.6, 1.76, -3.92, 0.13, 3.5, 0.13, 0x4f5656);
    box(1.6, 3.23, -3.79, 0.42, 0.71, 0.35, 0x252f32);
    box(1.6, 3.42, -3.6, 0.17, 0.16, 0.07, 0x7d4639);
    box(1.6, 3.13, -3.6, 0.17, 0.16, 0.07, 0x8cdd93);
    if (!reducedMotion) {
      for (let i = 0; i < 38; i++) {
        const rx = Math.sin(i * 37.17) * 11,
          rz = Math.cos(i * 81) * 4;
        box(
          rx,
          5 - ((time * 7.7 + i * 3.2) % 5),
          rz,
          0.012,
          0.21,
          0.012,
          0x9ca9aa,
          0.23,
        );
      }
    }
  } else if (set === "ferry") {
    const ferry = ferryFrame(progress, reducedMotion);
    pan(...ferry.camera);
    box(0, 0.015, -0.85, 70, 0.06, 16.3, 0x3f6064);
    box(0, 0.13, 7.2, 70, 0.25, 5.5, 0x525a4c);
    box(0, 0.19, -12.1, 70, 0.38, 5.4, 0x4c554d);
    for (let i = 0; i < 64; i++) {
      const x = Math.sin(i * 37.17) * 15,
        z = Math.cos(i * 76) * 7 - 0.79;
      box(
        x + (reducedMotion ? 0 : 0.24 * Math.sin(time + i)),
        0.048,
        z,
        0.38 + (i % 7) * 0.29,
        0.011,
        0.11 + (i % 3) * 0.035,
        i % 3 ? 0x718580 : 0x9a8d70,
      );
    }
    for (let i = 0; i < 22; i++)
      box(
        0.29,
        0.41,
        5.5 - i * 0.36,
        2.52,
        0.118,
        0.334,
        i % 3 ? 0x96846a : 0xaa9371,
      );
    for (const side of [-1, 1]) {
      const x = 0.29 + side * 1.22;
      for (let j = 0; j < 7; j++)
        box(x, 0.44, 5.35 - j * 1.16, 0.19, 1.05, 0.17, 0x756750);
      box(x, 0.97, 1.8, 0.11, 0.08, 7.28, 0x786653);
    }
    const ferryZ = ferry.ferryZ;
    if (!reducedMotion) {
      for (let i = 0; i < 10; i++) {
        const wake = i / 10;
        box(
          -0.74 + wake * 1.75,
          0.064,
          ferryZ - 1.46 - wake * 1.4,
          0.7 + 0.8 * wake,
          0.013,
          0.047,
          i % 2 ? 0x7d9690 : 0x607a77,
          wake * 0.26,
        );
      }
    }
    box(-1.57, 0.35, ferryZ, 6.2, 0.5, 2.63, 0x655b46);
    box(-1.52, 0.63, ferryZ, 6.1, 0.19, 2.52, 0xa38960);
    box(-3.34, 1.25, ferryZ, 2.06, 1.14, 1.48, 0x626e64);
    box(-3.3, 1.88, ferryZ, 2.21, 0.19, 1.64, 0x866952);
    box(-3.3, 1.45, ferryZ + 0.768, 1.33, 0.43, 0.048, 0xc0ad67);
    box(-3.3, 1.45, ferryZ + 0.814, 0.047, 0.43, 0.05, 0x595b50);
    box(1.63, 0.69, ferryZ, 1.27, 0.13, 1.81, 0x56574d, -0.14);
    for (const z of [-1.0, 1.0])
      box(-1.14, 0.91, ferryZ + z, 0.12, 0.29, 0.12, 0x504e43);
    box(3.88, 0.18, -4.75, 0.72, 0.44, 0.73, 0x9c5e40);
    box(3.88, 0.52, -4.75, 0.36, 0.33, 0.31, 0xc7a158);
    box(
      3.88,
      0.73,
      -4.75,
      0.32,
      0.14,
      0.29,
      reducedMotion || time % 1.6 < 0.62 ? 0xf8cc76 : 0x775436,
    );
    actor(0.15, ferry.personZ, Math.PI, "civilian", ferry.walking);
    for (let i = -5; i <= 5; i++) {
      const x = i * 3.1,
        d = -10.2 + Math.cos(i * 3.4) * 1.4;
      box(x, 1.0, d, 0.29, 2.0, 0.3, 0x4e4b45);
      box(x, 2.41, d, 1.88, 2.89, 1.72, i % 2 ? 0x4e6157 : 0x49594e, i * 0.22);
    }
  } else if (ward) {
    const letter = heading.includes("СЕГОДНЯ");
    const camp = heading.includes("ЛАГЕРЬ");
    const bedside = campWard(progress, reducedMotion);
    if (camp) pan(...bedside.camera);
    else if (letter)
      pan(2.61 - u * 0.86, 2.3 + u * 0.11, 1.73 - u * 0.36, 1.1, 1.3, -0.56);
    else pan(3.15 - u * 1.5, 2.2 - u * 0.38, 5.08 - u * 0.86, 0, 1.13, -0.37);
    box(0, 2.1, -3.15, 13, 4.3, 0.55, 0x59665b);
    box(-4, 2, 0, 0.53, 4.2, 6.1, 0x4d5650);
    box(0, 0.39, 0.03, 1.56, 0.28, 2.92, 0x414844);
    box(0, 0.59, 0.03, 1.5, 0.25, 2.88, 0xb7bda0);
    // Mattress under the patient; only the lower half is covered.
    box(0, .805, .66, 1.31, .23, 1.49, 0x9cae99,0,0,0,"fabric");
    box(0, .795, -1.01, .85, .135, .63, 0xe6e1d1,0,0,0,"fabric");
    // Layered quilt folds along the sides, not eight bars across the face.
    box(0,.922,.71,1.28,.032,1.36,0xa5b59f,0,0,0,"fabric");
    box(0,.942,.006,1.29,.047,.12,0xb1c1ab,0,0,0,"fabric");
    for(let i=0;i<5;i++){
      const z=.2+i*.225;
      box(0,.945,z,1.23,.009,.012,0x869b89,0,0,0,"fabric");
    }
    for(const side of [-1,1]){
      box(side*.661,.817,.67,.035,.20,1.41,0x829783,0,0,0,"fabric");
      box(side*.61,.934,.65,.025,.018,1.36,0xbac6b1,0,0,0,"fabric");
    }
    if (camp) {
      // The protagonist's bedside and the occupied neighboring beds share the frame.
      for (const x of [-2.3, 2.45]) {
        box(x, 0.32, -1.23, 1.32, 0.19, 2.31, 0x6a7364);
        box(x, 0.55, -1.23, 1.3, 0.28, 2.22, 0xc1ba9c);
        box(x, 0.75, -0.91, 1.22, 0.16, 1.57, x < 0 ? 0x788783 : 0x959c84);
        box(x, 0.78, -1.98, 0.63, 0.14, 0.53, 0xe0d5b3);
        box(x, 0.91, -1.97, 0.36, 0.25, 0.35, 0xd4a28a);
        box(x, 0.999, -2.085, 0.35, 0.08, 0.2, x < 0 ? 0x514031 : 0x60564a);
        for (const z of [-2.14, -0.3])
          for (const side of [-1, 1])
            box(x + side * 0.54, 0.17, z, 0.075, 0.36, 0.08, 0x666456);
      }
      for (const x of [-3.1, -1.05, 1.05, 3.1])
        box(x, 3.22, -0.27, 0.12, 0.12, 4.7, 0x98947e);
      box(0, 3.36, -0.4, 6.3, 0.14, 4.4, 0xa0a28e);
      for (let i = -3; i <= 3; i++) {
        box(i * 1.2, 1.37, -2.845, 0.042, 2.54, 0.038, 0x6a7265);
        box(i * 1.2, 2.93, -2.829, 1.12, 0.055, 0.05, 0xa1a085);
      }
      box(2.14, 1.47, -2.81, 0.68, 0.51, 0.02, 0xe4ddba);
      box(2.14, 1.46, -2.794, 0.23, 0.36, 0.015, 0x944c41);
      box(2.14, 1.46, -2.791, 0.4, 0.12, 0.015, 0x944c41);
      actor(
        bedside.ninaX,
        bedside.ninaZ,
        bedside.ninaYaw,
        "civilian",
        bedside.walking,
        2,
        true,
        {walk:bedside.walkAmount,gesture:bedside.gesture,
          lean:bedside.gesture*.17,
          nod:reducedMotion?-.08:-.06+bedside.gesture*.06+Math.sin(time*2.8)*.04,
          clipboard:true},
      );
      if (!paused && time >= 0.88 && !(cues & 4)) {
        cues |= 4;
        sound(470, 0.15, 0.043, "sine");
      }
    }
    drawWardPatient(camp?bedside:campWard(.08,true),time,reducedMotion);
    // IV stand with a visible fluid bag and tubing, kept off the actor's face.
    box(-1.43,.035,.96,.46,.045,.45,0x7d8171,0,0,0,"metal");
    box(-1.43,1.31,.96,.06,2.52,.06,0x8f9b9b,0,0,0,"metal");
    box(-1.31,2.50,.96,.28,.05,.05,0x8f9b9b,0,0,0,"metal");
    box(-1.18,2.22,.96,.21,.33,.13,0xc0cfb8,0,0,0,"plastic");
    box(-1.18,2.12,.96,.185,.12,.112,0xa3b8a2,0,0,0,"plastic");
    box(-1.18,1.64,.96,.012,.82,.014,0xd3cdb3,0,0,0,"plastic");
    for (const x of [-0.61, 0.61]) {
      box(x, 0.22, -0.92, 0.1, 0.45, 0.12, 0x726f62);
      box(x, 0.22, 1.05, 0.1, 0.45, 0.12, 0x726f62);
      box(x, 0.66, 1.17, 0.06, 0.36, 0.04, 0x89887a);
    }
    box(0, 0.86, 1.17, 1.25, 0.04, 0.05, 0x89887a);
    box(1.55, .50, -.91, .69, .91, .85, 0x6f6552);
    box(1.55,.976,-.91,.73,.041,.88,0x9d8b72,0,0,0,"wood");
    box(1.40, 1.014, -.84, .31,.034,.31,0xe5d2a4,0,0,0,"fabric");
    box(1.68, 1.081,-.92,.17,.17,.17,0x9b6949,0,0,0,"plastic");
    box(1.68,1.17,-.92,.135,.015,.135,0x372c29);
    box(1.78,1.095,-.92,.065,.065,.035,0x9b6949,0,0,0,"plastic");
    for(let i=0;i<4;i++)box(1.40,1.036,-.96+i*.048,.21,.006,.009,0x8a6e58);
    for (let i = 0; i < 6; i++) {
      box(-3.74, 2.6, 0.21 - i * 0.34, 0.02, 0.57, 0.3, 0x898f76);
      box(-3.68, 2.47, 0.21 - i * 0.34, 0.1, 0.014, 0.29, 0x5a675b);
    }
    box(-2.2, 1.27, -1.62, 1.55, 2.55, 0.61, 0x444f48);
    for (let i = 0; i < 5; i++)
      box(-2.2, 0.36 + i * 0.42, -1.27, 1.37, 0.038, 0.06, 0xadb199);
    box(0, 3.67, 0.12, 2.04, 0.14, 0.39, 0x555449);
    box(0, 3.585, 0.12, 1.89, 0.04, 0.29, 0xffe6a1);
    box(0, 2.08, -2.83, 12, 0.06, 0.1, 0x3f4540);
    for (const x of [-2.4, 1.7, 2.7, 3.8])
      box(x, 2.0, -2.85, 0.1, 0.25, 0.13, 0x7d7861);
  } else if (receiver) {
    const camp = heading.startsWith("ЛАГЕРЬ");
    const playback = camp || heading.includes("ЗАПИСЬ");
    const radio = radioFrame(progress, reducedMotion);
    if (playback) pan(...radio.camera);
    else pan(0.87 - u * 0.37, 1.51 - u * 0.09, 2.55 - u * 0.52, 0, 1.09, 0);
    if (camp && !paused && radio.onAir && !(cues & 8)) {
      cues |= 8;
      noise(0.33, 0.058);
      sound(615, 0.22, 0.042, "triangle");
    }
    box(0, 1.75, -1.24, 8, 3.5, 0.2, 0x4d575b);
    box(0, 0.83, -0.06, 3.4, 0.15, 1.19, 0x625747);
    box(0, 1.055, -0.12, 1.57, 0.35, 0.74, 0x283237);
    box(0, 1.1, 0.261, 1.38, 0.19, 0.025, 0x59645f);
    box(-0.23, 1.119, 0.28, 0.69, 0.1, 0.011, 0x222525);
    for (let i = 0; i < 15; i++)
      box(
        -0.54 + i * 0.045,
        1.114,
        0.288,
        0.009,
        i % 5 ? 0.042 : 0.072,
        0.008,
        0xd1ae68,
      );
    const needle = playback
      ? -0.41 +
        0.43 * radio.search +
        (radio.onAir && !reducedMotion ? 0.019 * Math.sin(time * 7) : 0)
      : 0.02;
    box(needle, 1.118, 0.301, 0.014, 0.095, 0.013, 0xea6e42);
    if (playback) {
      const live = radio.onAir;
      box(-0.63, 1.165, 0.301, 0.071, 0.069, 0.035, live ? 0xff5442 : 0x803b2c);
      for (let i = 0; i < 11; i++) {
        const h = Math.max(
          0.012,
          (0.053 + 0.039 * Math.sin(i * 2.37 + radio.phase * 58)) *
            radio.carrier,
        );
        box(
          -0.41 + i * 0.032,
          1.055 + h * 0.5,
          0.312,
          0.017,
          h,
          0.012,
          0x75b990,
        );
      }
    }
    box(0.41, 1.115, 0.3, 0.15, 0.13, 0.095, 0x262727);
    box(0.62, 1.115, 0.3, 0.11, 0.095, 0.075, 0x282624);
    // Dial notch rotates as an operator's hand searches for the frequency.
    const dialAngle=radio.search*Math.PI*1.6;
    box(.41+Math.cos(dialAngle)*.048,1.115+Math.sin(dialAngle)*.048,.353,.018,.018,.014,0xc9c6a9);
    if(playback&&radio.tuning>.015){
      const reach=radio.tuning;
      const wristX=1.13-.60*reach,wristY=1.29-.17*reach,wristZ=.68-.25*reach;
      const dx=1.82-wristX,dy=1.37-wristY,dz=.65-wristZ;
      const length=Math.hypot(dx,dy,dz);
      box((1.82+wristX)/2,(1.37+wristY)/2,(.65+wristZ)/2,.17,length+.04,.17,
        0x68776a,0,Math.asin(dz/length),Math.atan2(-dx,dy), "fabric");
      box(wristX,wristY,wristZ,.16,.12,.19,0xc99c78,0,-.24,.15,"plastic");
      // A tiny indicator label is reflected by the faceplate, not a floating UI.
      box(-.63,1.255,.268,.10,.018,.009,0xd0b58a);
    }
    for (let i = 0; i < 6; i++)
      box(0.67, 1.24, -0.41 + i * 0.04, 0.13, 0.008, 0.01, 0x10191c);
    box(-0.68, 1.66, -0.42, 0.022, 0.92, 0.026, 0x8b8b82, 0.08);
    box(-1.18, 0.932, 0.05, 0.51, 0.035, 0.65, 0xa08a62, 0.12);
    box(1.09, 0.93, 0.04, 0.22, 0.035, 0.31, 0xc0ad81, -0.15);
    box(1.02, 1.22, -0.17, 0.23, 0.55, 0.028, 0x464e50);
    box(1.02, 1.51, -0.08, 0.46, 0.11, 0.28, 0x8d7560);
    for (let i = 0; i < 8; i++)
      box(-3 + i * 0.72, 2.19, -1.1, 0.66, 0.04, 0.07, 0x737b70);
  } else if (lab) {
    pan(0.7 - 2.7 * u, 1.6 + 0.45 * u, 4.7 - u, 0, 1.27, 0);
    box(0, 3, -3, 19, 6, 0.3, 0x3e5361);
    for (let i = -4; i <= 4; i++) {
      box(i * 1.6, 1.9, -2.5, 1.55, 3.8, 0.68, 0x233440);
      for (let k = 0; k < 8; k++) {
        box(i * 1.6, 0.35 + k * 0.42, -2.1, 1.35, 0.3, 0.2, 0x51616a);
        box(
          i * 1.6 - 0.41,
          0.35 + k * 0.42,
          -1.96,
          0.21,
          0.08,
          0.08,
          Math.sin(time * 5 + i + k) > 0 ? 0xffbe53 : 0x101c25,
        );
      }
    }
    actor(
      -0.94,
      -0.4,
      0.15 + (reducedMotion ? 0 : Math.sin(time) * 0.38),
      "civilian",
    );
    box(0, 0.6, 0.5, 4, 1.16, 0.85, 0x775345);
    box(0.65, 1.64, 0.5, 1.44, 0.95, 0.45, 0x192832);
    box(0.65, 1.65, 0.74, 1.28, 0.75, 0.04, 0x153941);
    for (let i = 0; i < 32; i++)
      box(
        0.04 + i * 0.038,
        1.64,
        0.78,
        0.028,
        0.04 +
          0.44 * Math.abs(Math.sin(i + time * 5) * Math.cos(i * 0.21 + time)),
        0.02,
        0x54f6b6,
      );
    for (let i = 0; i < 9; i++) {
      box(
        -1.12 + i * 0.1,
        1.19,
        0.82,
        0.07,
        0.07,
        0.08,
        i === Math.floor(time * 5) % 9 ? 0xff7532 : 0x343632,
      );
    }
    box(-1.35, 1.34, 0.57, 0.8, 0.36, 0.33, 0x222826);
    box(-1.58, 1.85, 0.56, 0.035, 1, 0.035, 0xada171);
    box(0.2, 1.21, 1.01, 0.7, 0.056, 0.25, 0x706354);
    for (let row = 0; row < 3; row++)
      for (let k = 0; k < 11; k++)
        box(
          -0.08 + k * 0.053,
          1.244,
          0.935 + row * 0.061,
          0.038,
          0.011,
          0.036,
          0xa59478,
        );
    for (let i = 0; i < 6; i++) {
      box(i - 2.5, 3.84, -0.4, 0.91, 0.11, 0.48, 0x4a4b41);
      box(i - 2.5, 3.77, -0.4, 0.77, 0.033, 0.36, 0xffdb83);
    }
    for (let i = 0; i < 5; i++)
      box(0, 3.1 + i * 0.088, -2.02, 16, 0.028, 0.044, 0x272e36);
  } else {
    for (let k = -7; k <= 7; k++) {
      const h = 7 + 5 * Math.abs(Math.sin(k * 23));
      box(
        k * 6,
        h * 0.29,
        -26 + Math.cos(k) * 2,
        8,
        h * 0.62,
        4,
        dawn ? 0x50494e : 0x333e50,
        k * 0.23,
      );
      box(
        k * 6 + 0.5,
        h * 0.51,
        -26 + Math.cos(k) * 2,
        4,
        h * 0.33,
        3,
        dawn ? 0x655457 : 0x465269,
        k * 0.37,
      );
    }
    if (set !== "bus")
      for (let k = -6; k <= 6; k++) {
        const h = 5 + Math.abs(Math.sin(k * 17)) * 9,
          x = k * 5,
          z = -19 + Math.cos(k) * 4;
        box(x, h / 2, z, 4.85, h, 5, k % 2 ? 0x605e5a : 0x414951);
        for (let j = 1; j < h; j += 1.55)
          for (let l = -1; l <= 1; l++)
            box(
              x + l * 1.36,
              j,
              z + 2.55,
              0.76,
              0.9,
              0.09,
              heading === "87,6 МГц"
                ? reducedMotion || time > ((k + 6 + j * 2 + l + 1) % 8) * 0.19
                  ? 0xffcf78
                  : 0x243447
                : Math.sin(l + k * j) > 0.45
                  ? 0xffbf57
                  : 0x243447,
            );
      }
    for (let k = -8; k <= 8; k++) {
      const x = k * 2.7,
        z = -8 + Math.sin(k * 31) * 2;
      box(x, 1, z, 0.35, 2, 0.35, 0x362c26);
      for (let j = 0; j < 7; j++) {
        const r = 1.33 - j * 0.16,
          y = 1.48 + j * 0.46;
        for (let b = 0; b < 4; b++) {
          const a = k * 2 + j * 0.81 + (b * Math.PI) / 2;
          box(
            x + Math.sin(a) * r * 0.39,
            y,
            z + Math.cos(a) * r * 0.39,
            r * 0.76,
            0.38,
            r * 0.85,
            b % 2 ? 0x31443d : 0x253731,
            a,
          );
        }
      }
    }
    box(0, 0.012, 0, 70, 0.024, 5.5, 0x282e38);
    for (let i = -12; i <= 12; i++)
      box(i * 2, 0.035, 0, 1, 0.02, 0.1, 0xc3ac77);
    for (let k = 0; k < 38; k++) {
      const x = Math.sin(k * 37.17) * 29,
        z = (3.05 + (k % 7) * 0.51) * (k % 2 ? 1 : -1);
      box(
        x,
        0.065,
        z,
        0.23 + (k % 4) * 0.26,
        0.092,
        0.29,
        k % 3 ? 0x57534a : 0x696052,
        k * 0.8,
      );
    }
    if (set === "bus" || train) {
      pan(-4 + u * 5, 1.52 + u * 0.64, 10.6 - u * 0.8, 0, 1.35, 0);
      if (!train)
        for (const side of [-0.86, 0.86]) {
          for (let i = 0; i < 21; i++)
            box(-7 + i * 0.54, 0.027, side, 0.37, 0.012, 0.095, 0x191f24);
        }
      for (let j = 0; j < (train ? 4 : 1); j++) {
        const x = train ? 17 - 32 * u + j * 9 : -7 + 9 * (1 - (1 - u) ** 3);
        for (let i = 0; i < 5; i++) {
          box(x - 3 + i * 1.5, 2.85, 0, 1, 0.18, 1.3, 0x49453b);
          box(
            x - 3 + i * 1.5,
            0.87,
            1.2,
            1.44,
            0.63,
            0.04,
            train ? 0x36554a : 0x9f4027,
          );
        }
        for (let i = 0; i < 3; i++)
          box(x + 4.28, 0.64 + i * 0.13, 0, 0.06, 0.055, 1.23, 0x262b30);
        box(x + 4.28, 1.96, 0, 0.06, 0.92, 2.02, 0x344354);
        box(x + 4.28, 1.96, 0, 0.09, 0.92, 0.07, 0x121c25);
        box(x, 0.51, 0, 8.8, 0.18, 2.52, 0x47473e);
        box(x, 1.5, 0, 8.5, 2.2, 2.38, train ? 0x39605c : 0xb44824);
        box(x, 2.68, 0, 8.6, 0.24, 2.45, 0xd7bd85);
        box(x, 1.34, 0, 8.55, 0.19, 2.43, 0xf5c384);
        for (let i = -3; i <= 3; i++)
          box(
            x + i,
            2,
            1.2,
            0.88,
            0.94,
            0.06,
            train && !subtitle.includes("товарный") ? 0xffc66a : 0x293f4b,
          );
        if (!train) {
          box(x + 2.95, 1.71, 1.24, 0.93, 1.62, 0.065, 0x242b2c);
          box(x + 2.95, 1.96, 1.29, 0.73, 0.85, 0.041, 0x3c5056);
          for (let i = 0; i < 5; i++)
            box(
              x + 0.46 + Math.sin(i * 1.257) * 0.15,
              2.13 + Math.cos(i * 1.257) * 0.15,
              1.25,
              0.037,
              0.23,
              0.012,
              0xdac59d,
            );
        }
        for (const a of [-1, 1]) {
          for (let i = 0; i < 16; i++) {
            const theta = (i * Math.PI) / 8 - x * 2;
            box(
              x + a * 2.9 + 0.38 * Math.cos(theta),
              0.52 + 0.38 * Math.sin(theta),
              1.16,
              0.26,
              0.26,
              0.39,
              i % 3 ? 0x15191e : 0x222528,
            );
          }
          box(x + a * 2.9, 0.52, 1.17, 0.69, 0.69, 0.34, 0x13181c);
          box(x + a * 2.9, 0.52, 1.38, 0.46, 0.46, 0.07, 0x666d70);
          box(x + 4.3, 0.96, a * 0.86, 0.11, 0.25, 0.37, 0xffcc66);
        }
      }
      if (train) {
        for (const side of [-1, 1])
          box(0, 0.13, side * 1.15, 66, 0.15, 0.13, 0x9a9287);
        for (let i = -25; i < 25; i++)
          box(i, 0.06, 0, 0.28, 0.09, 3.2, 0x594432);
      }
      if (train) actor(0, 3, -2 + u * 1.7, "civilian");
      else actor(-0.8 + u * 1.7, 3 - u * 1.18, 2.64, "hero", !reducedMotion);
    } else {
      for (let i = 0; i < 13; i++) {
        const r = 1.4 - i * 0.09;
        for (const side of [-1, 1])
          box(
            4 + side * r,
            i + 0.5,
            -5,
            0.18,
            1.1,
            0.22,
            i % 2 ? 0xeed7ba : 0xa33921,
          );
        box(4, i, -5, 2 * r, 0.15, 0.25, 0x873423);
      }
      box(
        4,
        13,
        -5,
        0.42,
        0.42,
        0.42,
        reducedMotion || time % 2.5 < 0.72 ? 0xff492b : 0x812d27,
      );
      if (set === "station") {
        // Begin at eye level on the two people; lift to reveal the tower above them.
        const rise = reducedMotion ? 0.42 : Math.max(0, (u - 0.24) / 0.76);
        const lookUp = rise * rise * (3 - 2 * rise);
        const step = Math.min(1, u / 0.41);
        const walk = step * step * (3 - 2 * step);
        pan(
          -2 + 3.2 * u,
          1.7 + 3.3 * lookUp,
          7.3 + lookUp * 5.7,
          0.35 + lookUp * 2.7,
          1.22 + lookUp * 4.78,
          -0.38 - lookUp * 3.85,
        );
        actor(
          -1.75 + walk * 0.74,
          0.75 - walk * 0.74,
          2.52 - lookUp * 0.33,
          "hero",
          !reducedMotion && step < 1,
        );
        actor(0.7, -0.7, -0.96 + lookUp * 3.1, "civilian");
      } else {
        pan(7 - 10 * u, 6 - 4 * u, 13 - 5 * u, 0, 1, -1);
        const crowd =
          heading === "Тишина" || heading === "87,6 МГц"
            ? 0
            : heading === "Один среди мёртвых"
              ? 1
              : 8;
        for (let i = 0; i < crowd; i++)
          actor(
            i * 2.1 - 7 + Math.sin(i * 5),
            Math.sin(i * 12) * 2 + u * 3 - 2,
            Math.sin(i) * 0.45,
            heading === "Один среди мёртвых"
              ? "hero"
              : dawn
                ? "civilian"
                : "infected",
            !reducedMotion,
          );
      }
    }
    if (!dawn && !reducedMotion)
      for (let i = 0; i < (lowPower ? 75 : 170); i++)
        box(
          Math.sin(i * 18) * 15,
          12 - ((time * 9 + i * 3.13) % 12),
          Math.cos(i * 44) * 10,
          0.018,
          0.34,
          0.018,
          0xa2b4c8,
        );
  }
  dynamic.end();
  dynamic.offset = 0;
  drawFrame(index);
}
