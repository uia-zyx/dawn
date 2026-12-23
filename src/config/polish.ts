export type GrassProfile = Readonly<{ density: number; patchWeight: number; lowScale: number }>;
export type ReadingProfile = Readonly<{ lead: number; charsPerSecond: number }>;
export type FogProfile = Readonly<{ rise: number; clear: number }>;
export type CivilianLook = Readonly<{ coat: number; cap: number; gear: number }>;

export const buildingCellSize = 54;
export const grassProfile: GrassProfile = { density: 3.7, patchWeight: 3, lowScale: 0.4 };
export const readingProfile: ReadingProfile = { lead: 2.5, charsPerSecond: 13.16 };
export const fogProfile: FogProfile = { rise: 6.25, clear: 8.95 };
export const modelLightness = 1.072;
export const gearLightness = 0.8;

export const civilianLooks: readonly CivilianLook[] = [
  { coat: 0x426577, cap: 0x913e2e, gear: 0xc3a17b }, // водитель
  { coat: 0x87543c, cap: 0x35383e, gear: 0x7d8f78 }, // механик
  { coat: 0x748e78, cap: 0xe9e1d0, gear: 0xe7d8be }, // санитарка
  { coat: 0x6a587e, cap: 0x344c6b, gear: 0xc6a652 }, // связистка
  { coat: 0x345962, cap: 0x31404c, gear: 0xc49456 }, // паромщик
  { coat: 0x596c48, cap: 0x343b2f, gear: 0xb69b77 }, // начальник поста
  { coat: 0xa26536, cap: 0x51402c, gear: 0xd8bf79 }, // электрик
  { coat: 0x487276, cap: 0x59634f, gear: 0xc2aa82 }, // проводник
  { coat: 0x9b8a73, cap: 0x594b42, gear: 0x7f9d87 }, // биолог
  { coat: 0x625465, cap: 0x524052, gear: 0xdcb29a }, // диспетчер
  { coat: 0x546577, cap: 0x364557, gear: 0x9fa7a8 }, // инженер
  { coat: 0x9b554e, cap: 0x75392e, gear: 0xe3baa0 }, // Анна
  { coat: 0x596c48, cap: 0x343b2f, gear: 0xb69b77 }, // Лев (позже)
  { coat: 0x9b554e, cap: 0x75392e, gear: 0xe3baa0 }, // Анна (позже)
];

export function scaleColor(color: number, factor: number) {
  const byte = (shift: number) => Math.max(0, Math.min(255, Math.round(((color >> shift) & 255) * factor)));
  return (byte(16) << 16) | (byte(8) << 8) | byte(0);
}
export function civilianLook(index: number, brightness = modelLightness, gear = gearLightness): CivilianLook {
  const look = civilianLooks[((index % civilianLooks.length) + civilianLooks.length) % civilianLooks.length];
  return { coat: scaleColor(look.coat, brightness), cap: look.cap, gear: scaleColor(look.gear, gear) };
}
export function grassCount(patch: number, noise: number, wet: boolean, low: boolean, p = grassProfile) {
  return Math.max(0, Math.min(10, Math.floor(
    (p.density + p.patchWeight * patch + 3 * noise + Number(wet) * 0.6) * (low ? p.lowScale : 1)
  )));
}
export function blendFog(current: number, target: number, dt: number, p = fogProfile) {
  const tau = target > current ? p.rise : p.clear;
  return current + (target - current) * (1 - Math.exp(-Math.max(0, dt) / tau));
}
export function readingDuration(subtitle: string, p = readingProfile) {
  return Math.min(13, Math.max(6, p.lead + Array.from(subtitle.trim()).length / p.charsPerSecond));
}
