# Legacy rural bridge: consistent deck material and continuous rails

The actual metal road bridge in seed `dawn`, near `(-1001.41, -762.50)`, appeared to be a checkerboard of dark and light squares. The cause was not a texture upload failure: the old 1 m deck cubes used colour-based material inference, and the random tint crossed the glass/metal threshold. Of the 242 actual occupied deck cells in the sampled bridge chunks, 191 were incorrectly glass and only 51 were metal. The same bridge also had 136 thick, cell-aligned rail/post boxes and 18 raised square paint boxes.

The native bridge renderer now uses explicit wood/metal/concrete deck materials and painted-metal/wood/concrete rail materials. Solid deck cells merge only into contiguous rectangles of the same style, retaining the exact occupied union and original top at 0.08 m. Timber retains its deliberate plank seams. The thin rails follow the existing exposed road edges rather than thick cell-wide blocks, with a world-space post phase and no rail across a road approach, junction, chunk seam or excavated hole. Existing path-aligned road dashes continue onto a solid bridge deck at the original top plus a 14 mm paint clearance. No new material, draw pass or changed collision is introduced.

The original compatibility-canvas/minimap ground records retain their original first seven fields. Bridge-only metadata is recorded during existing generation, so ordinary chunks do not scan their ground boxes a second time. No road shape, terrain height, bridge water-depth or existing audio surface mapping is changed.

Actual old/new comparison across nine generated chunks matched exactly: 9,801 terrain sample pairs, 84 prop records, 9,612 original fallback ground records, 242 bridge water/swimming/footstep-material contact samples, and 50 samples along the actual walking route.

| Rendered bridge geometry in sampled chunks | Before | After |
| --- | ---: | ---: |
| Deck box instances | 242 | 17 |
| Incorrect glass deck cells | 191 | 0 |
| Rail/post box instances | 136 | 56 |
| Raised square paint boxes | 18 | 0 |
| Total bridge box instances | 396 | 73 |

Low/High generated identical bridge geometry; the occupied metal deck area is exactly 242 m² and 72 exposed road-cell edges retain the continuous curb and upper rail. Excising an actual occupied cell leaves its 1 m² hole rather than merging across it; the water/swimming/audio rule still applies. The replacement bridge paint adds 184 vertices / 90 triangles to the existing terrain draw (two real excavated-cell checks confirmed no paint over a hole). The isolated bridge visual geometry goes from 4,752 box triangle instances to 966 box-plus-paint triangle instances, with no additional draw pass. These are geometry measurements, not hardware FPS results.

Test with `npx vitest run tests/legacy-bridge-visual.test.ts tests/legacy-road-decals.test.ts tests/bridge-footsteps.test.ts`.

Matched actual Chromium software-WebGL captures (same seed, position, 12:31 daylight, Low quality, 800×580 viewport, 384×278 internal) show the dark checker cells gone, directional road dashes across the deck, and thinner continuous red rails along the original stepped road boundary. The original deck outline is deliberately retained. Both samples completed without page/shader errors; native draw calls retain the same 24/33 alternating pattern. Sampled triangle instances were 37,846/46,618/38,034/46,618/38,036 before and 42,838/36,166/43,222/36,354/43,222 after, with the same alternating scene draw modes. No FPS or physical hardware claim follows from these samples.

Native proof: `DAWN_DIST=... DAWN_CHROMIUM=... DAWN_QUALITY=low DAWN_WIDTH=800 DAWN_HEIGHT=580 DAWN_SHOT=... python tests/legacy-bridge-visual-browser.py`.
