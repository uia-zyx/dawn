import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { sequence, type Shot } from "../config/film";
import { subtitleDuration } from "../config/filmTiming";
import { world as w } from "./state";
import { useUI } from "../ui/store";
import { scene, dynamic, camera, sun, ambient } from "./render";
import { drawPerson, localBox } from "./models";
import { keys } from "../systems/input";
import { noise, sound } from "../systems/audio";

const altitude = 600;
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
  scene.shadowsEnabled = false;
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
    useUI.setState({ film: { heading, subtitle, index, total: shots.length, paused } });
    return;
  }
  dynamic.offset = 0;
  scene.activeCamera = camera;
  scene.shadowsEnabled = w.shadows;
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
  const [set] = shots[index],
    reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    u = reducedMotion ? 0.4 : time / shotDuration;
  const ward = set === "ward",
    lab = set === "lab" || ward,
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
    lens.setTarget(new Vector3(a, altitude + b, c));
  };
  scene.fogDensity = lab ? 0.026 : 0.034;
  scene.fogColor.set(
    dawn ? 0.93 : 0.22,
    dawn ? 0.53 : 0.31,
    dawn ? 0.32 : 0.46,
  );
  scene.clearColor.set(scene.fogColor.r, scene.fogColor.g, scene.fogColor.b, 1);
  sun.direction.set(0.55, -0.64, 0.8).normalize();
  sun.diffuse.set(1, 0.75, 0.51);
  sun.intensity = 1.5;
  ambient.intensity = lab ? 0.66 : 0.84;
  ambient.diffuse.set(0.75, 0.82, 1);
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
  if (ward) {
    pan(3.1-u*2.7,1.9+u*.36,4.35-u*.8,0,.91,-.45);
    box(0,2.1,-3.15,13,4.3,.55,0x59665b);
    box(-4,2,0,.53,4.2,6.1,0x4d5650);
    box(0,.39,.03,1.56,.28,2.92,0x414844);
    box(0,.59,.03,1.5,.25,2.88,0xb7bda0);
    box(0,.81,.39,1.31,.26,1.99,0x889c83);
    box(0,.91,-.97,.46,.39,.49,0xd3a782);
    box(1.38,.73,-.60,.69,1.24,.91,0x6f6552);
    box(1.29,1.41,-.5,.36,.065,.37,0xe5d2a4);
    box(1.57,1.54,-.74,.19,.28,.18,0x715039);
    box(-2.2,1.27,-1.62,1.55,2.55,.61,0x444f48);
    for(let i=0;i<5;i++) box(-2.2,.36+i*.42,-1.27,1.37,.038,.06,0xadb199);
    box(-1.35,1.27,.53,.077,2.54,.07,0xaaa18d);
    box(-1.35,2.29,.53,.24,.31,.16,0xbfd1a1);
    box(0,3.8,.12,2.04,.10,.39,Math.sin(time*8)>.80?0x887d61:0xffe6a1);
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
    for (let i = 0; i < 6; i++)
      box(i - 2.5, 3.9, -0.4, 0.98, 0.12, 0.5, 0xffdb83);
  } else {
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
            Math.sin(l + k * j) > 0.45 ? 0xffbf57 : 0x243447,
          );
    }
    for (let k = -8; k <= 8; k++) {
      const x = k * 2.7,
        z = -8 + Math.sin(k * 31) * 2;
      box(x, 1, z, 0.35, 2, 0.35, 0x362c26);
      for (let j = 0; j < 5; j++)
        box(x, 1 + j * 0.68, z, 2.4 - j * 0.4, 1.4, 2.4 - j * 0.4, 0x253d35, k);
    }
    box(0, 0.012, 0, 70, 0.024, 5.5, 0x282e38);
    for (let i = -12; i <= 12; i++)
      box(i * 2, 0.035, 0, 1, 0.02, 0.1, 0xc3ac77);
    if (set === "bus" || train) {
      pan(-4 + u * 6, 1.6 + u * 1.3, 9, 0, 1.2, 0);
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
          box(x + i, 2, 1.2, 0.88, 0.94, 0.06, train ? 0xffc66a : 0x293f4b);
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
      actor(0, 3, -2 + u * 1.7, "civilian");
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
        for (let i = 0; i < 8; i++)
          actor(
            i * 2.1 - 7 + Math.sin(i * 5),
            Math.sin(i * 12) * 2 + u * 3 - 2,
            Math.sin(i) * 0.45,
            dawn ? "civilian" : "infected",
            true,
          );
      }
    }
    if (!dawn && !reducedMotion)
      for (let i = 0; i < 350; i++)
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
  scene.render();
}
