import { drawFrame, armFrameCheck } from "./frame";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { sequence, type Shot } from "../config/film";
import { subtitleDuration } from "../config/filmTiming";
import { world as w } from "./state";
import { useUI } from "../ui/store";
import { scene, dynamic, camera, lowPower } from "./render";
import {
  enterFilmLight,
  filmAltitude as altitude,
  filmLight,
} from "./filmLight";
import { drawPerson, localBox } from "./models";
import { keys } from "../systems/input";
import { suspendGameplayLights } from "./lighting";
import { noise, sound } from "../systems/audio";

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
  useUI.setState({ film: { ...film, paused } });
}
export function nextShot(skip = false) {
  if (w.state !== "film") return;
  time = 0;
  beat = -1;
  index++;
  if (!skip && shots[index]) {
    const [, heading, subtitle] = shots[index];
    shotDuration = subtitleDuration(subtitle);
    useUI.setState({
      film: { heading, subtitle, index, total: shots.length, paused },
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
  const pulse = Math.floor(time / 0.75);
  if (pulse === beat) return;
  beat = pulse;
  const audio = w.audio;
  if (!audio || w.muted) return;
  const gain = audio.createGain(),
    osc = audio.createOscillator(),
    t = audio.currentTime;
  osc.type = "sine";
  osc.frequency.value = [146.83, 220, 293.66, 349.23, 329.63, 220, 196, 110][
    (pulse + index * 2) % 8
  ];
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(0.052, t + 0.08);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
  osc.connect(gain);
  gain.connect(audio.destination);
  osc.start();
  osc.stop(t + 1.7);
  if (!pulse) {
    noise(0.7, 0.04);
    sound(72, 1.8, 0.08, "sine");
  }
}
export function filmFrame(dt: number) {
  if (!paused) time += Math.min(0.2, dt);
  if (time >= shotDuration) {
    nextShot();
    return;
  }
  if (!paused) score();
  const [set, heading, subtitle] = shots[index],
    reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches,
    u = reducedMotion
      ? 0.4
      : (time / shotDuration) ** 2 * (3 - (2 * time) / shotDuration);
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
  dynamic.begin();
  dynamic.offset = altitude;
  const box = dynamic.box.bind(dynamic);
  const actor = (
    x: number,
    z: number,
    angle: number,
    kind: string,
    run = false,
  ) => {
    const person = {
      x,
      z,
      angle,
      hp: 100,
      type: kind,
      step: time * 9 + x,
      moving: run,
    };
    drawPerson(person, kind === "infected");
    if (kind === "civilian") {
      localBox(person, 0, 1.85, 0, 0.61, 0.18, 0.6, 0x6d281c);
      localBox(person, 0, 1.26, 0, 0.78, 0.18, 0.55, 0xd86032);
    }
  };
  box(0, -0.17, -10, 100, 0.32, 100, lab ? 0x343f45 : 0x474947);
  if (lab) {
    for (let x = -6; x <= 6; x++) box(x, 0.003, 0, 0.018, 0.012, 12, 0x232e34);
    for (let z = -4; z <= 6; z++) box(0, 0.003, z, 12, 0.012, 0.018, 0x232e34);
  }
  if (set==="crash") {
    const t=reducedMotion?.67:u;
    pan(7-t*1.6,3.8,7.8-t*1.4,0,.7,0);
    box(0,.01,0,45,.04,6.1,0x353942);
    for(let i=-3;i<=3;i++)box(.36,.046,i*.72,.41,.026,.41,0xd7d3bb);
    for(const side of [-1,1]){
      box(0,.14,side*3.43,45,.28,.66,0x586365);
      for(let j=-3;j<=3;j++){
        box(j*3.4,2.4,side*7.6,3.15,4.8,4,0x46525b);
        for(let l=0;l<2;l++)box(j*3.4,1.66+l*1.56,side*5.56,1.08,.72,.07,l?0xf9b978:0x70858c);
      }
    }
    const x=-14+t*15.3,z=t*t*.47;
    box(x,.71,z,4.87,1.1,2.1,0x8caaa2);
    box(x-.49,1.48,z,3.42,.88,2.04,0x8daba0);
    box(x+1.06,1.50,z+.05,.78,.62,1.96,0x3c545c);
    box(x+2.42,.74,z, .13,.59,1.98,0x717875);
    for(const side of [-1,1]){
      box(x+2.53,.81,z+side*.66,.08,.23,.42,0xffd18a);
      for(const wheel of [-1.57,1.38])box(x+wheel,.39,z+side*.97,.82,.77,.24,0x191c20);
    }
    actor(.65,3.9-3.15*t,Math.PI,"civilian",!reducedMotion);
    box(-1.6,1.76,3.85,.13,3.5,.13,0x4f5656);
    box(-1.6,3.36,3.94,.37,.67,.26,0x252f32);
    box(-1.6,3.12,4.08,.17,.16,.07,0x7dc782);
  } else if (ward) {
    const letter = heading.includes("СЕГОДНЯ");
    if (letter)
      pan(2.61 - u * 0.86, 2.3 + u * 0.11, 1.73 - u * 0.36, 1.1, 1.3, -0.56);
    else pan(3.15 - u * 1.5, 2.2 - u * 0.38, 5.08 - u * 0.86, 0, 1.13, -0.37);
    box(0, 2.1, -3.15, 13, 4.3, 0.55, 0x59665b);
    box(-4, 2, 0, 0.53, 4.2, 6.1, 0x4d5650);
    box(0, 0.39, 0.03, 1.56, 0.28, 2.92, 0x414844);
    box(0, 0.59, 0.03, 1.5, 0.25, 2.88, 0xb7bda0);
    box(0, 0.81, 0.39, 1.31, 0.26, 1.99, 0x889c83);
    box(0, 0.79, -0.99, 0.86, 0.14, 0.63, 0xe3dbc1);
    if(heading.includes("ЛАГЕРЬ")){
      for(const x of [-2.46,2.64]){
        box(x,.54,-.96,1.46,.21,2.41,0x777e70);
        box(x,.71,-.53,1.27,.14,1.55,0x88957c);
        box(x,.76,-1.69,.34,.28,.37,0xc38d74);
      }
      for(const x of [-3.1,-1.05,1.05,3.1])box(x,3.22,-.27,.12,.12,4.7,0x98947e);
      box(0,3.36,-.4,6.3,.14,4.4,0xa0a28e);
    }
    const breath = reducedMotion ? 0 : 0.028 * Math.sin(time * 2.5);
    box(0, 0.93 + breath, -0.97, 0.43, 0.33, 0.41, 0xb8886e);
    box(0, 1.071 + breath, -1.05, 0.44, 0.1, 0.29, 0x443028);
    for (const x of [-0.105, 0.105])
      box(
        x,
        0.979 + breath,
        -0.756,
        0.092,
        time < 0.32 && !reducedMotion ? 0.012 : 0.032,
        0.016,
        0x463533,
      );
    box(0, 0.934 + breath, -0.747, 0.072, 0.051, 0.067, 0xb58264);
    for (let k = 0; k < 8; k++)
      box(
        -0.51 + k * 0.145,
        0.945,
        -0.41,
        0.054,
        0.013,
        1.42,
        k % 2 ? 0x889c83 : 0x798c78,
      );
    box(0.64, 0.84, -0.36, 0.18, 0.16, 0.48, 0xb48b72);
    box(0.64, 0.929, -0.3, 0.19, 0.035, 0.086, 0xdedbc3);
    for (const x of [-0.61, 0.61]) {
      box(x, 0.22, -0.92, 0.1, 0.45, 0.12, 0x726f62);
      box(x, 0.22, 1.05, 0.1, 0.45, 0.12, 0x726f62);
      box(x, 0.66, 1.17, 0.06, 0.36, 0.04, 0x89887a);
    }
    box(0, 0.86, 1.17, 1.25, 0.04, 0.05, 0x89887a);
    box(-1.35, 0.03, 0.87, 0.43, 0.04, 0.44, 0x777663);
    box(1.38, 0.73, -0.6, 0.69, 1.24, 0.91, 0x6f6552);
    box(1.29, 1.41, -0.5, 0.36, 0.065, 0.37, 0xe5d2a4);
    box(1.49, 1.49, -0.52, 0.2, 0.16, 0.19, 0x9b6949);
    box(1.49, 1.576, -0.52, 0.16, 0.023, 0.15, 0x372c29);
    box(1.615, 1.5, -0.52, 0.074, 0.071, 0.036, 0x9b6949);
    for (let i = 0; i < 4; i++)
      box(
        1.26,
        1.445,
        -0.6 + i * 0.04,
        0.14 + (i % 2) * 0.03,
        0.004,
        0.009,
        0x8a6e58,
      );
    for (let i = 0; i < 6; i++) {
      box(-3.74, 2.6, 0.21 - i * 0.34, 0.02, 0.57, 0.3, 0x898f76);
      box(-3.68, 2.47, 0.21 - i * 0.34, 0.1, 0.014, 0.29, 0x5a675b);
    }
    box(-2.2, 1.27, -1.62, 1.55, 2.55, 0.61, 0x444f48);
    for (let i = 0; i < 5; i++)
      box(-2.2, 0.36 + i * 0.42, -1.27, 1.37, 0.038, 0.06, 0xadb199);
    box(-1.35, 1.27, 0.53, 0.077, 2.54, 0.07, 0xaaa18d);
    box(-1.35, 2.29, 0.53, 0.24, 0.31, 0.16, 0xbfd1a1);
    box(0, 3.67, 0.12, 2.04, 0.14, 0.39, 0x555449);
    box(0, 3.585, 0.12, 1.89, 0.04, 0.29, 0xffe6a1);
    box(0, 2.08, -2.83, 12, 0.06, 0.1, 0x3f4540);
    for (const x of [-2.4, 1.7, 2.7, 3.8])
      box(x, 2.0, -2.85, 0.1, 0.25, 0.13, 0x7d7861);
  } else if (receiver) {
    pan(0.87 - u * 0.37, 1.48 - u * 0.09, 2.55 - u * 0.52, 0, 1.06, 0);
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
    box(0.02, 1.118, 0.301, 0.014, 0.095, 0.013, 0xea6e42);
    box(0.41, 1.115, 0.3, 0.15, 0.13, 0.095, 0x262727);
    box(0.62, 1.115, 0.3, 0.11, 0.095, 0.075, 0x282624);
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
    actor(-0.94, -0.4, 0.15 + Math.sin(time) * 0.38, "civilian");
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
        Math.sin(time * 5) > 0 ? 0xff492b : 0x812d27,
      );
      if (set === "station") {
        pan(-2 + 4 * u, 1.5 + 3 * u, 6 + u * 6, 1, 1.6 + u * 3, -2);
        actor(-1, 0, 2.7, "hero");
        actor(0.7, -0.7, -1, "civilian");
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
