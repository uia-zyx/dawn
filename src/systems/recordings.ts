import { world } from "../engine/state";
import { collected } from "../engine/world";
import { show, type Action } from "../ui/store";
import { save } from "./save";
import { sound, noise } from "./audio";
import type { Site } from "../engine/region";

const tapes = [
  "Лиза, 17:56. Мы забрались наверх, чтобы поймать папин передатчик. Снизу зовут его голосом. Но папа всегда сначала стучит в микрофон. Два раза.",
  "Саша, 18:12. Нашёл у лифта провод. Лиза привязала звезду на конце и спустила её к окну. Если кто-нибудь увидит, пусть знает, мы здесь.",
  "Гриша, 19:03. Дочка, вижу твою звезду. Я понял. Слова они повторяют, а стук нет. Слышишь? Тук-тук. На рассвете передам всем.",
];
export const tapeCount = () =>
  Array.from(collected).filter((key) => key.startsWith("tape:")).length;
export function tapeAction(site: Site, back: () => void): Action[] {
  const id = "tape:" + site.x + ":" + site.z,
    n = tapeCount();
  if (
    world.survival ||
    world.ending ||
    site.floors < 3 ||
    site.floors !== world.floor ||
    collected.has(id) ||
    n >= 3
  )
    return [];
  return [
    [
      "Включить магнитофон",
      () => {
        collected.add(id);
        save();
        noise(0.45, 0.05);
        sound(212, 0.1);
        setTimeout(() => sound(212, 0.1), 320);
        show(
          "Бумажные звёзды · " + (n + 1) + " / 3",
          tapes[n] +
            (n === 2 ? "\n\nНовый канал открыт на центральном пульте." : ""),
          [["Вернуться к ящику", back]],
        );
      },
    ],
  ];
}
export function tapeJournal(back: () => void) {
  const n = tapeCount();
  show(
    "Бумажные звёзды · " + n + " / 3",
    [
      n === 3
        ? "Передайте двойной стук на центральном пульте."
        : "На карте M выберите «Город». Обыщите ящики на последних этажах трёх разных домов высотой от трёх этажей. Найдите записи детей, пропавших у автобуса.",
      ...tapes.slice(0, n),
    ].join("\n\n"),
    [["В журнал", back]],
  );
}
