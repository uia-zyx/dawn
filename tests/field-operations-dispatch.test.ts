import { expect, test, vi } from "vitest";
import { planExpedition } from "../src/config/expedition";
import { expandedOperations } from "../src/config/fieldOperationsExpansion";
import { operationTarget, operate } from "../src/systems/fieldOperations";

const runtime = vi.hoisted(() => ({
  collected: new Set<string>(),
  world: { journey: { choices: [true], stage: 2 }, floor: 1, lift: false,
    player: { x: 0, z: 0, car: undefined } },
  openFieldTask: vi.fn(), resumeGame: vi.fn(), save: vi.fn(), notify: vi.fn(),
}));
vi.mock("../src/engine/region", () => ({ expedition: [], shore: () => 2 }));
vi.mock("../src/engine/state", () => ({ world: runtime.world }));
vi.mock("../src/engine/world", () => ({ collected: runtime.collected }));
vi.mock("../src/ui/store", () => ({ show: vi.fn() }));
vi.mock("../src/systems/fieldTasks", () => ({
  openFieldTask: runtime.openFieldTask, openFieldRadio: vi.fn(),
}));
vi.mock("../src/systems/session", () => ({ resumeGame: runtime.resumeGame }));
vi.mock("../src/systems/save", () => ({ save: runtime.save }));
vi.mock("../src/systems/hud", () => ({ notify: runtime.notify }));
vi.mock("../src/systems/fieldProgress", () => ({
  solvedKey: (kind: string, index: number) => `field:solved:${kind}:${index}`,
  skippedKey: (id: string) => "field:skipped:" + id.replace(/^field:solved:/, ""),
}));

test("dispatch opens only authored puzzle data, not an ordinary result string, and keeps cargo until delivery", () => {
  const mission = planExpedition("dawn", { x: 1, z: 2 })[1];
  const steps = expandedOperations[1];
  const approach = () => {
    const target = operationTarget(mission)!;
    expect(target).toBeDefined();
    runtime.world.player.x = target.x;
    runtime.world.player.z = target.z;
  };
  approach(); operate(mission);
  expect(runtime.openFieldTask).not.toHaveBeenCalled();
  expect(runtime.collected.has("exp-op:1:0")).toBe(true);
  expect(runtime.collected.has("exp-cargo:1")).toBe(true);
  expect(runtime.notify).toHaveBeenLastCalledWith(steps[0][3]);

  approach(); operate(mission);
  expect(runtime.openFieldTask).toHaveBeenCalledExactlyOnceWith(
    steps[1][4], expect.any(Function), expect.any(Function), expect.any(Function),
  );
  expect(runtime.collected.has("exp-op:1:1")).toBe(false);
  const success = runtime.openFieldTask.mock.calls[0][1] as () => void;
  success();
  expect(runtime.collected.has("exp-op:1:1")).toBe(true);
  expect(runtime.collected.has("exp-cargo:1")).toBe(true);

  approach(); operate(mission);
  expect(runtime.openFieldTask).toHaveBeenCalledTimes(1);
  expect(runtime.collected.has("exp-op:1:2")).toBe(true);
  expect(runtime.collected.has("exp-cargo:1")).toBe(false);
  expect(runtime.collected.has("field:solved:remote:1")).toBe(true);
  expect(operationTarget(mission)).toBeUndefined();
  expect(runtime.world.journey.choices).toEqual([true]);
  expect(runtime.save).toHaveBeenCalledTimes(3);
});
