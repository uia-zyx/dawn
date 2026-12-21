import { expect, test } from "vitest";
import { bindings, keyLabel, remap } from "../src/config/controls";
test("stair direction displays the actual remapped movement key", () => {
  const old = { ...bindings };
  try {
    expect(remap("KeyW", "ArrowUp")).toBe(true);
    expect(keyLabel("KeyW")).toBe("↑");
    expect(keyLabel("KeyS")).toBe("S");
  } finally { Object.assign(bindings, old); }
});
