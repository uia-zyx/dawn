import { approachArrival, ridePrefix } from "../config/fieldOperations";
import { formatDistance, type Mission } from "../config/expedition";
import { world } from "../engine/state";
import { updateCamera } from "../engine/camera";
import { obstacleAt, vehicleObstacleAt } from "../engine/collision";
import { atBuilding, expandAround, shore } from "../engine/region";
import { collected, updateWorld } from "../engine/world";
import { dist } from "../engine/math";
import { show, type Action } from "../ui/store";
import { notify } from "./hud";
import { resumeGame } from "./session";
import { save } from "./save";

const used = (m: Mission) =>
  [...collected].some((key) => key.startsWith(ridePrefix(m.index)));
export const expeditionPassengerMeters = () =>
  [...collected].reduce((sum, key) => {
    const n = key.match(/^exp-ride:\d+:(\d+)$/);
    return n ? sum + Number(n[1]) : sum;
  }, 0);

export function transitActions(
  m: Mission,
  target: { x: number; z: number },
  back: () => void,
): Action[] {
  const arrival = approachArrival(m.trail, target);
  const start = m.trail[0];
  const eligible = () =>
    !!arrival &&
    world.journey.choices.length === m.index &&
    world.journey.stage === 0 &&
    !world.survival &&
    !world.ending &&
    !world.player.car &&
    world.floor === 1 &&
    !world.lift &&
    !!start &&
    dist(start, world.player) < 38 &&
    !used(m);
  if (!eligible() || !arrival) return [];
  return [
    [
      "Дождаться попутной колонны",
      () =>
        show(
          "Попутная колонна",
          `Колонна везёт до дорожной остановки (${formatDistance(arrival.meters)}). Придётся пройти оставшийся подход и выполнить все действия на посту. Машина останется здесь. Путь запишется как пассажирский.`,
          [
            ["Остаться на дороге", back],
            [
              "Поехать пассажиром",
              () => {
                if (!eligible()) {
                  back();
                  return;
                }
                const p = world.player;
                const original = { x: p.x, z: p.z };
                const { point, before } = arrival;
                const d =
                  Math.hypot(point.x - before.x, point.z - before.z) || 1;
                const dx = (point.x - before.x) / d,
                  dz = (point.z - before.z) / d;
                expandAround(point);
                let stopped = false;
                for (const back of [0, 6, 13])
                  for (const side of [3.7, -3.7, 6, -6, 0]) {
                    const x = point.x - dx * back + dz * side,
                      z = point.z - dz * back - dx * side;
                    if (
                      stopped ||
                      shore(x, z) < 1.25 ||
                      atBuilding({ x, z }, 0.65)
                    )
                      continue;
                    Object.assign(p, { x, z });
                    updateWorld();
                    if (
                      obstacleAt(x, z, 0.62, 1) ||
                      vehicleObstacleAt(x, z, 0.72, 1)
                    )
                      continue;
                    stopped = true;
                  }
                if (!stopped) {
                  Object.assign(p, original);
                  updateWorld();
                  updateCamera(0, true);
                  resumeGame();
                  notify(
                    "У остановки нет безопасной площадки. Поезжайте обычным путем.",
                  );
                  return;
                }
                p.moving = false;
                world.footSink = 0;
                world.dayTime =
                  (world.dayTime + Math.max(0.035, arrival.meters / 47000)) %
                  24;
                collected.add(ridePrefix(m.index) + Math.round(arrival.meters));
                updateCamera(0, true);
                resumeGame();
                save();
                notify("КОЛОННА · ДО ПОСТА ОСТАЛСЯ ПЕШИЙ ПОДХОД");
              },
            ],
          ],
        ),
    ],
  ];
}
