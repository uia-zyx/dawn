import type { Mission } from "./expedition";
import type { FieldPuzzle } from "./fieldChallenges";
import type { Point } from "../engine/types";
import { expandedRoadStories } from "./roadStoryExpansion";

type Item = "water" | "parts" | "food" | "bandages";
type Change = readonly [Item, number];
type Branch = Readonly<{
  action: string;
  body: string;
  journal: string;
  cost?: Change;
  reward?: Change;
}>;
export type RoadStory = Readonly<{
  id: string;
  post: number;
  title: string;
  place: string;
  lead: string;
  body: string;
  prop: "cache" | "radio" | "frame";
  puzzle?: FieldPuzzle;
  branches: readonly [Branch, Branch];
  echo?: string;
  // A prior optional decision can earn a small, explicit material benefit.
  // Never required for progress. The original branch cost/reward stay intact.
  linkedBonus?: Readonly<{ when: 0 | 1; branch: 0 | 1; note: string; reward: Change }>;
}>;

const originalRoadStories: readonly RoadStory[] = [
  {
    id: "four-mugs",
    post: 0,
    title: "Четыре кружки",
    place: "Ниша дорожной будки",
    lead: "Под зарубками Гриша находит записку от Лизы: «Если вернётесь до нас, загляните в нишу у обочины». Отсюда туда недалеко.",
    body: "Четыре кружки стоят дном вверх, чтобы в них не падал пепел. На ручке самой маленькой выцарапана звезда. Под ней записка Лизы: «Когда ищете нас, не называйте имён по радио. Просто оставьте воду».",
    prop: "cache",
    branches: [
      {
        action: "Оставить бутылку воды · −1",
        body: "Ты прячешь воду под перевёрнутой кружкой. Гриша берёт звезду за условный знак, а не повод объявлять имена в эфире.",
        journal:
          "Вода оставлена у четырёх кружек; детские имена не ушли в эфир.",
        cost: ["water", 1],
      },
      {
        action: "Перенести знак на обочину",
        body: "Ты рисуешь звезду на стороне столба, видимой с дороги. Запас воды у тебя, зато следующий водитель увидит, где искать нишу.",
        journal:
          "Звезда перенесена к дороге; нишу теперь можно узнать с машины.",
      },
    ],
  },
  {
    id: "quiet-window",
    post: 5,
    title: "Окно тишины",
    place: "Резервная коробка ретранслятора",
    lead: "С коробки местной станции на северную обочину уходит тонкий провод. Кто-то продлил его уже после эвакуации.",
    body: "Из динамика раз за разом звучит один и тот же голос. Между повторами другой человек успевает сказать «не отвечайте». Настрой запасной приёмник и проверь, кто держит линию.",
    prop: "radio",
    puzzle: {
      kind: "radio",
      title: "Резервный приёмник",
      clue: "Карандашом на табличке: слушать 94,3 МГц. Не передавай имён.",
      frequency: 943,
    },
    echo: "four-mugs",
    branches: [
      {
        action: "Передать условный знак",
        body: "Мира узнаёт условную звезду. Рация находит ответ на паузу, а ложный голос продолжает повторяться поверх помех.",
        journal: "Живой голос подтверждён условным знаком.",
        reward: ["water", 1],
      },
      {
        action: "Записать обе паузы",
        body: "Ты сохраняешь оба фрагмента с метками времени. По ним Мира сможет отличить запись от голоса без риска для тех, кто слушает.",
        journal: "Сохранена запись двух несовпадающих пауз ретранслятора.",
      },
    ],
  },
  {
    id: "orange-ribbon",
    post: 24,
    title: "Лента на снегу",
    place: "Стойка зимней тропы",
    lead: "Вера видит на старой схеме боковую зимнюю тропу и подпись «крепление проверить вручную». Крепление должно быть рядом с дорогой.",
    body: "Рядом с дорогой лежит выдернутый колышек. Оранжевая лента натянута поверх старого маршрута. Тонкий слой снега скрывает промоину, рядом сохранился сухой обход.",
    prop: "frame",
    puzzle: {
      kind: "sequence",
      title: "Проверка крепления",
      clue: "На дощечке: сначала освободить ленту из-под снега, потом проверить стойку и отметить сухой обход.",
      controls: [
        "Проверить стойку",
        "Отметить обход",
        "Освободить ленту",
        "Потянуть за трос",
      ],
      order: [2, 0, 1],
    },
    echo: "quiet-window",
    branches: [
      {
        action: "Закрепить ленту · −1 деталь",
        body: "Ты ставишь крепление так, чтобы красный край был виден навстречу ветру. Вера сможет послать пеших в обход промоины.",
        journal: "Лента закреплена: у промоины обозначен сухой обход.",
        cost: ["parts", 1],
      },
      {
        action: "Отметить промоину в атласе",
        body: "Стойка шатается. Ты обводишь опасное место и не называешь его безопасным. Вера предупреждает следующий отряд.",
        journal:
          "На карту нанесена промоина; движение по старой тропе не рекомендовано.",
      },
    ],
  },
  {
    id: "plate-and-paper",
    post: 37,
    title: "Пластина и бумага",
    place: "Складной столик геопоста",
    lead: "За геопостом виден столик топографов. На боку мелом написано «бумагу не жечь».",
    body: "На столике лежит металлическая пластина с выбитыми отметками. В журнале Корина та же схема, но рядом с одним домом нет номера. Кто-то вычеркнул людей, не координату.",
    prop: "cache",
    puzzle: {
      kind: "evidence",
      title: "Сверка полевой схемы",
      clue: "Нужны два независимых источника с номером дома и временем отметки. Что сверить?",
      items: [
        {
          name: "Пластина с номером",
          detail: "Номер дома выбит на полевой пластине до эвакуации.",
          relevant: true,
        },
        {
          name: "Чеки на бензин",
          detail: "Только литры, номера машины и дата.",
          relevant: false,
        },
        {
          name: "Дневник геодезиста",
          detail: "Содержит время последнего визита и номер дома.",
          relevant: true,
        },
      ],
    },
    branches: [
      {
        action: "Оставить копию для группы Веры",
        body: "Ты снимаешь оттиск пластины. Вера отправит его вместе со своим дневником, чтобы пропавший адрес остался в двух архивах.",
        journal: "Номер дома восстановлен для Веры по двум источникам.",
      },
      {
        action: "Передать оригинал Анне",
        body: "Анна получит оригинал и запросит подтверждение от соседнего поста. Пустить в эфир один лист без проверки не получится.",
        journal: "Оригинал полевой схемы передан Анне на независимую проверку.",
      },
    ],
  },
  {
    id: "lamp-at-well",
    post: 48,
    title: "Лампа у колодца",
    place: "Навес дежурного",
    lead: "Дежурный пишет: «Если услышите меня снизу, не лезьте. Проверьте ящик под навесом. Вытяну шнур, когда будет чисто».",
    body: "Шнур натягивается дважды и замирает. По фонарю видно, что под навесом ночуют люди. В записке просят оставить бинт или подать знак без крика.",
    prop: "cache",
    echo: "four-mugs",
    branches: [
      {
        action: "Оставить бинт · −1",
        body: "Ты кладёшь бинт под лампу. Дежурный отвечает тихим стуком и сообщает, что люди выбрались на поверхность.",
        journal: "Бинт оставлен дежурному; группа вышла из колодца.",
        cost: ["bandages", 1],
      },
      {
        action: "Отметить безопасный выход",
        body: "Ты закрепляешь записку у выхода так, чтобы её было видно снизу. Дежурный выводит людей по одному, без переклички.",
        journal: "Тихий выход отмечен; дежурный вывел людей без переклички.",
      },
    ],
  },
  {
    id: "third-copy",
    post: 62,
    title: "Третья копия",
    place: "Шкаф топливного дежурного",
    lead: "В списке машин есть помета «третью копию хранить у бокового шкафа». В ней не про топливо, а про тех, кому его так и не выдали.",
    body: "Третья копия подписана тремя разными руками. Группа просит унести её из одного штаба, но сохранить доказательство выдачи для тех, кто остался без машины.",
    prop: "radio",
    puzzle: {
      kind: "evidence",
      title: "Сверка третьей копии",
      clue: "Отдели подтверждения выдачи от предположений о том, кто уехал.",
      items: [
        {
          name: "Два подписанных талона",
          detail:
            "В талонах есть время, фактический остаток и подписи получателей.",
          relevant: true,
        },
        {
          name: "Обещание в журнале",
          detail: "Объём обещан, фактической выдачи и подписи нет.",
          relevant: false,
        },
        {
          name: "Мерная ведомость",
          detail: "Канистра взвешена до и после выдачи, время совпадает.",
          relevant: true,
        },
      ],
    },
    echo: "plate-and-paper",
    branches: [
      {
        action: "Разделить копии между постами",
        body: "Соседние посты получат по экземпляру. Теперь ни один дежурный не сможет стереть историю выдачи в одиночку.",
        journal: "Топливный журнал распределён между независимыми постами.",
      },
      {
        action: "Оставить под пломбой у дежурного",
        body: "Ты закрываешь шкаф при свидетелях. Оригинал цел, водители знают, кто и когда может открыть его снова.",
        journal: "Оригинал опечатан при свидетелях; порядок доступа записан.",
      },
    ],
  },
];

export const roadStories: readonly RoadStory[] = [...originalRoadStories, ...expandedRoadStories].sort((a,b)=>a.post-b.post);
export const roadStoryFor = (index: number) =>
  roadStories.find((s) => s.post === index);
export const roadStoryKey = (id: string, bit: "lead" | "ready" | "a" | "b" | "linked") =>
  `roadstory:${id}:${bit}`;
export function roadStoryOutcome(id: string, has: (key: string) => boolean) {
  return has(roadStoryKey(id, "a"))
    ? 0
    : has(roadStoryKey(id, "b"))
      ? 1
      : undefined;
}

// Grant a link only when that earlier outcome is already recorded. Resolving
// an earlier case later does not retroactively grant a reward.
export function roadStoryBonus(s: RoadStory, has: (key:string)=>boolean) {
  return s.echo && s.linkedBonus && roadStoryOutcome(s.echo,has) === s.linkedBonus.when
    ? s.linkedBonus : undefined;
}

export function roadStoryStop(
  post: Pick<Mission, "x" | "z" | "trail">,
  safe: (x: number, z: number) => boolean,
): Point {
  const prior = post.trail.at(-2) ?? { x: post.x, z: post.z + 1 };
  const d = Math.hypot(prior.x - post.x, prior.z - post.z) || 1;
  const dx = (prior.x - post.x) / d,
    dz = (prior.z - post.z) / d;
  for (const back of [6, 12, 21, 28])
    for (const side of [9, -9, 14, -14, 19, -19]) {
      const x = post.x + back * dx - side * dz;
      const z = post.z + back * dz + side * dx;
      if (safe(x, z)) return { x, z };
    }
  return { x: post.x + 5 * dx, z: post.z + 5 * dz };
}
