import type { Point } from "../engine/types";

export type ResidentRole = "guard" | "guide" | "civilian" | "patient";
export type Escort = { anchor: Point; until: number };
export const escortRange = 56;
export const escortDuration = 150;

export function residentRole(
  id: number,
  camp = false,
  bunker = false,
  script?: { name: string; patient?: boolean },
): ResidentRole {
  if (script)
    return script.patient
      ? "patient"
      : /дежурный|санитар/i.test(script.name)
        ? "guard"
        : "civilian";
  if (camp || bunker || id === 5 || id === 12 || id === 13) return "guard";
  if (id === 0 || id === 4 || id === 7) return "guide";
  return "civilian";
}

export function acceptsEscort(
  role: ResidentRole,
  hp: number,
  hostile: boolean,
) {
  return role === "guide" && hp >= 45 && !hostile;
}

export function escortIsActive(
  escort: Escort | undefined,
  now: number,
  actor: Point,
  player: Point,
) {
  if (!escort || escort.until <= now) return false;
  const within = (p: Point) =>
    Math.hypot(p.x - escort.anchor.x, p.z - escort.anchor.z) <= escortRange;
  return within(actor) && within(player);
}

export function dangerResponse(
  role: ResidentRole,
  hp: number,
  distance: number,
  enemies: number,
): "flee" | "defend" {
  if (role === "patient" || role === "civilian") return "flee";
  if (
    hp < 37 ||
    (distance < 3.2 && enemies > 1) ||
    (role === "guide" && distance < 4.1)
  )
    return "flee";
  return "defend";
}

/** Rank short escape candidates by distance from danger, not from the player. */
export function retreatCandidates(
  actor: Point,
  enemy: Point,
  anchor: Point,
  id: number,
): Point[] {
  const away = Math.atan2(actor.z - enemy.z, actor.x - enemy.x);
  const reach = 7.5 + (id % 4) * 0.8;
  const angles = [0, -0.55, 0.55, -1.05, 1.05, -1.57, 1.57];
  return angles
    .map((offset) => ({
      x: actor.x + Math.cos(away + offset) * reach,
      z: actor.z + Math.sin(away + offset) * reach,
    }))
    .filter((p) => Math.hypot(p.x - anchor.x, p.z - anchor.z) < 26)
    .sort((a, b) => {
      const score = (p: Point) =>
        Math.hypot(p.x - enemy.x, p.z - enemy.z) * 2 -
        Math.hypot(p.x - anchor.x, p.z - anchor.z) * 0.46;
      return score(b) - score(a);
    });
}
