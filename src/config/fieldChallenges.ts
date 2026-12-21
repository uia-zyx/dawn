export type RadioPuzzle = {
  kind: "radio";
  title: string;
  clue: string;
  frequency: number;
  reply?: { prompt: string; options: string[]; answer: number };
};
export type EvidencePuzzle = {
  kind: "evidence";
  title: string;
  clue: string;
  items: { name: string; detail: string; relevant: boolean }[];
};
export type SequencePuzzle = {
  kind: "sequence";
  title: string;
  clue: string;
  controls: string[];
  order: number[];
};
export type CrossingPuzzle = {
  kind: "crossing";
  title: string;
  clue: string;
  size: number;
  start: number;
  finish: number;
  blocked: number[];
};
export type FieldPuzzle =
  RadioPuzzle | EvidencePuzzle | SequencePuzzle | CrossingPuzzle;

type EvidenceRow = [name: string, detail: string, relevant: boolean];
export const tuningMin = 824;
export const tuningMax = 1060;
export const frequencyText = (n: number) =>
  (n / 10).toFixed(1).replace(".", ",");
export function hashField(text: string) {
  let total = 0x811c9dc5;
  for (const char of text)
    total = Math.imul(total ^ (char.codePointAt(0) ?? 0), 0x01000193);
  return total >>> 0;
}
const seededSort = <T>(values: T[], seed: number) =>
  values
    .map((value, i) => ({ value, key: hashField(seed + ":" + (i + 1)) }))
    .sort((a, b) => a.key - b.key)
    .map((p) => p.value);
export function signalStrength(value: number, frequency: number) {
  const found = Math.exp(-((value - frequency) ** 2) / 20);
  const decoy1 = 0.61 * Math.exp(-((value - (frequency - 23)) ** 2) / 35);
  const decoy2 = 0.47 * Math.exp(-((value - (frequency + 16)) ** 2) / 60);
  return Math.round(100 * Math.max(found, decoy1, decoy2));
}
export function reachStep(from: number, to: number, size: number) {
  return (
    to >= 0 &&
    to < size * size &&
    (Math.abs(to - from) === size ||
      (Math.abs(to - from) === 1 &&
        Math.floor(to / size) === Math.floor(from / size)))
  );
}
function seq(
  title: string,
  text: string,
  correct: string[],
  decoy: string[],
  seed: number,
): SequencePuzzle {
  const controls = seededSort([...correct, ...decoy], seed);
  return {
    kind: "sequence",
    title,
    clue: text,
    controls,
    order: correct.map((p) => controls.indexOf(p)),
  };
}
function evidence(
  title: string,
  clue: string,
  rows: EvidenceRow[],
  seed: number,
): EvidencePuzzle {
  return {
    kind: "evidence",
    title,
    clue,
    items: seededSort(rows, seed).map(([name, detail, relevant]) => ({
      name,
      detail,
      relevant,
    })),
  };
}
function crossing(title: string, clue: string, seed: number): CrossingPuzzle {
  const templates = [
    [1, 7, 9, 10, 14, 18, 19, 21],
    [1, 3, 6, 8, 11, 13, 16, 18],
    [1, 2, 6, 11, 13, 21],
    [3, 6, 8, 11, 14, 16, 18, 20],
  ];
  return {
    kind: "crossing",
    title,
    clue,
    size: 5,
    start: 0,
    finish: 24,
    blocked: templates[seed % templates.length],
  };
}
function radio(
  title: string,
  seed: number,
  note: string,
  fixed?: number,
  search = false,
): RadioPuzzle {
  const frequency = fixed ?? 858 + (seed % 165);
  const variants = [
    [
      "Два коротких, затем пауза",
      "ответить двумя короткими сигналами и выдержать паузу",
    ],
    ["Один длинный", "ответить одним длинным сигналом"],
    ["Три коротких без паузы", "ответить тремя короткими сигналами без паузы"],
  ] as const;
  const [correct, prompt] = variants[(seed >>> 8) % 3];
  const options = seededSort(variants.map((x) => x[0]) as string[], seed);
  const offset = 4 + (seed % 5);
  const clue =
    search && seed % 3 === 0
      ? `Диапазон поиска: ${frequencyText(frequency - 5)}–${frequencyText(frequency + 5)} МГц. Ищите чистый голос, не просто пик на шкале.`
      : search && seed % 3 === 1
        ? `Частота на старой наклейке: ${frequencyText(frequency - offset)} МГц. Поправка журнала: +${frequencyText(offset)} МГц.`
        : `Рабочий канал: ${frequencyText(frequency)} МГц.`;
  return {
    kind: "radio",
    title,
    frequency,
    clue: note + " " + clue,
    reply:
      seed % 3 === 0
        ? {
            prompt: "На полях журнала: " + prompt + ".",
            options,
            answer: options.indexOf(correct),
          }
        : undefined,
  };
}

export function legacyChallenge(
  i: number,
  title: string,
  worldSeed: string,
): FieldPuzzle {
  const seed = hashField(worldSeed + ":base:" + i);
  switch (i) {
    case 0:
      return radio(title, seed, "На крышке рации нацарапано: «Анна».", 876);
    case 1:
      return seq(
        title,
        "На крышке: отключить нагрузку, подать питание от бака, проверить холостой ход, только потом вернуть нагрузку.",
        [
          "Отключить нагрузку",
          "Подать топливо",
          "Проверить холостой ход",
          "Вернуть нагрузку",
        ],
        ["Замкнуть все цепи"],
        seed,
      );
    case 2:
      return evidence(
        title,
        "Проверьте записи. Нужны две свежие улики, которые подтверждают, где находятся пациенты сейчас.",
        [
          ["Лист обхода", "Сегодня: «всех перевели в нижнее помещение».", true],
          [
            "Доска вызова",
            "Нижнее помещение: вызов принят после эвакуации.",
            true,
          ],
          [
            "Рекламный буклет",
            "Прошлогодний план больницы; не отмечает перевод.",
            false,
          ],
          [
            "Лист доставки",
            "Поставка хлеба в столовую отменена неделю назад.",
            false,
          ],
        ],
        seed,
      );
    case 3:
      return radio(
        title,
        seed,
        "Мира пометила на карточке единственную частоту, на которой паромщик просит ответить.",
      );
    case 4:
      return crossing(
        title,
        "На схеме переправы отметьте сухой маршрут от синей клетки к жёлтой, обходя повреждённые секции.",
        seed,
      );
    case 5:
      return evidence(
        title,
        "Выберите две вещи, по которым Лев сможет сверить нужды группы, не включая свет снаружи.",
        [
          [
            "Список прибывших",
            "Свежий список людей с пометками о помощи.",
            true,
          ],
          [
            "Инвентарная тетрадь",
            "Дежурный сверил оставшиеся пайки перед бурей.",
            true,
          ],
          ["Пачка объявлений", "Старые объявления о закрытии рынка.", false],
          [
            "Номерная табличка",
            "На ней номер ворот, но не люди или припасы.",
            false,
          ],
        ],
        seed,
      );
    case 6:
      return seq(
        title,
        "Инструкция к этому игровому щиту: выключить резерв, снять лишнюю нагрузку, выбрать одну линию, перепроверить индикацию.",
        [
          "Выключить резерв",
          "Снять лишнюю нагрузку",
          "Выбрать линию",
          "Сверить индикацию",
        ],
        ["Подать ток на обе линии"],
        seed,
      );
    case 7:
      return radio(
        title,
        seed,
        "На схеме метеопоста отмечен местный аварийный канал, не общая частота.",
      );
    case 8:
      return evidence(
        title,
        "Найдите две части архива, где отдельно записано, как колония повторяет голоса и как Анна её подавляла.",
        [
          ["Катушка 04", "Запись первого повторения голоса.", true],
          [
            "Полевой журнал",
            "Способ подавления роста и результат проверки.",
            true,
          ],
          ["Личная записка", "Список покупок, оставленный на полке.", false],
          ["Сломанный диктофон", "Пустой отсек без носителя.", false],
        ],
        seed,
      );
    case 9:
      return crossing(
        title,
        "Проведите маршрут из депо на выход. Синие клетки не повреждены, красные пути закрыты.",
        seed,
      );
    case 10:
      return evidence(
        title,
        "Отберите действующие исходные данные для проверки расчётов, не устные заверения.",
        [
          [
            "Журнал замеров",
            "Последнее время измерения и показатели поля.",
            true,
          ],
          [
            "Схема узлов",
            "Пронумерованные отводы совпадают с текущими замерами.",
            true,
          ],
          [
            "Пропуск Корина",
            "Подтверждает допуск, но не содержит измерений.",
            false,
          ],
          ["Старая выписка", "До первой перенастройки поля.", false],
        ],
        seed,
      );
    case 11:
      return seq(
        title,
        "Анна оставила порядок работы: открыть папку, проверить контрольную сумму, включить накопитель, подготовить вывод.",
        [
          "Открыть папку",
          "Сверить контрольную сумму",
          "Подключить накопитель",
          "Подготовить вывод",
        ],
        ["Удалить черновики"],
        seed,
      );
    default:
      return radio(
        title,
        seed,
        "Лев оставил на борту машины условный канал сборного пункта.",
      );
  }
}

export function remoteChallenge(
  index: number,
  task: "signal" | "search" | "cross",
  title: string,
  place: string,
  scene: string,
  worldSeed: string,
): FieldPuzzle {
  const seed = hashField(worldSeed + ":station:" + index);
  if (task === "signal")
    return radio(
      title,
      seed,
      `Канал поста «${place}». ${scene}`,
      undefined,
      true,
    );
  if (task === "cross") {
    if (seed % 4 !== 0)
      return crossing(
        title,
        `${scene} По схеме отметьте проход, обходя закрытые секции.`,
        seed,
      );
    return seq(
      title,
      `${scene} Проверка перехода: сверить начало и конец, отвести сигнальные огни на край, проверить путь целиком.`,
      [
        "Сверить начало",
        "Сверить дальний знак",
        "Перенести огни к краю",
        "Подтвердить проход",
      ],
      ["Погасить все сигналы"],
      seed,
    );
  }
  if (seed % 5 === 0)
    return seq(
      title,
      `${scene} Сохраните находку: снимите ярлык, сверьте журнал, проверьте целостность и упакуйте.`,
      [
        "Снять ярлык",
        "Сверить журнал",
        "Проверить целостность",
        "Упаковать находку",
      ],
      ["Стереть маркировку"],
      seed,
    );
  const marks = [
    "меловая черта",
    "двойная насечка",
    "узел на бечёвке",
    "белая точка",
    "след красной охры",
  ];
  const wanted = marks[seed % marks.length];
  const wrong = marks[(seed + 1) % marks.length];
  return evidence(
    title,
    `${scene} На первом месте обнаружена метка «${wanted}». Отберите два свидетельства с такой же меткой.`,
    [
      ["Карточка осмотра", `В правом углу: ${wanted}.`, true],
      ["Обрывок журнала", `В строке выезда: ${wanted}.`, true],
      ["Архивный конверт", `На обороте: ${wrong}.`, false],
      [
        "Лист без отметок",
        "Поверхность размокла, отметку различить нельзя.",
        false,
      ],
    ],
    seed,
  );
}
export function finalChallenge(seed: string): FieldPuzzle {
  return seq(
    "Центральный пульт",
    "Анна записала порядок: остановить автоповтор, прослушать вход, открыть ручной режим, подтвердить готовность.",
    [
      "Остановить автоповтор",
      "Проверить вход",
      "Открыть ручной режим",
      "Подтвердить готовность",
    ],
    ["Замкнуть выход сразу"],
    hashField(seed + ":final"),
  );
}
