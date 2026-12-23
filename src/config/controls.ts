export const actions: Record<string, string> = {
  KeyW: "Вперёд",
  KeyS: "Назад",
  KeyA: "Влево",
  KeyD: "Вправо",
  ShiftLeft: "Бег",
  KeyC: "Скрытность",
  KeyE: "Дверь или машина",
  KeyQ: "Радиосвязь",
  KeyJ: "Журнал",
  KeyI: "Рюкзак",
  KeyP: "Погода",
  KeyV: "Удар",
  KeyX: "Шумовая приманка",
  KeyT: "Слить топливо",
  KeyY: "Заправить машину",
  KeyL: "Поджечь траву",
  KeyB: "Бросить коктейль",
  KeyR: "Перезарядка",
  KeyF: "Аптечка",
  KeyH: "Питомец",
  KeyU: "Фонарик",
  Space: "Ручник",
};
export const bindings: Record<string, string> = Object.fromEntries(
  Object.keys(actions).map((k) => [k, k]),
);
try {
  Object.assign(bindings, JSON.parse(localStorage.getItem("ds.keys") || "{}"));
} catch {}
if (Object.keys(actions).some(k=>k!=="KeyH"&&bindings[k]===bindings.KeyH))
  bindings.KeyH=["KeyU","KeyN","KeyK","KeyO"].find(code=>!Object.values(bindings).includes(code))??"";
if (Object.keys(actions).some(k=>k!=="KeyY"&&bindings[k]===bindings.KeyY))
  bindings.KeyY = ["KeyU","KeyH","KeyB","KeyN"].find(code=>!Object.values(bindings).includes(code)) ?? "";
if (Object.keys(actions).some(k=>k!=="KeyB"&&bindings[k]===bindings.KeyB))
  bindings.KeyB=["KeyH","KeyU","KeyN","KeyK"].find(code=>!Object.values(bindings).includes(code))??"";
if (Object.keys(actions).some(k=>k!=="KeyU"&&bindings[k]===bindings.KeyU))
  bindings.KeyU=["KeyN","KeyK","KeyO","KeyZ"].find(code=>!Object.values(bindings).includes(code))??"";
export function keyLabel(action: string) {
  const key = bindings[action] ?? action;
  return ({
    ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→",
    Space: "Пробел", ShiftLeft: "Shift",
  } as Record<string, string>)[key] ?? key.replace(/^Key/, "");
}
export function resolveKey(code: string) {
  const key = Object.keys(bindings).find((k) => bindings[k] === code);
  return key ?? (actions[code] ? "" : code);
}
export function remap(action: string, key: string) {
  if (
    !actions[action] ||
    !/^Key[A-Z]$|^ShiftLeft$|^Space$|^Arrow(Up|Down|Left|Right)$/.test(key)
  )
    return false;
  const other = resolveKey(key);
  if (actions[other]) bindings[other] = bindings[action];
  bindings[action] = key;
  try {
    localStorage.setItem("ds.keys", JSON.stringify(bindings));
  } catch {}
  return true;
}
