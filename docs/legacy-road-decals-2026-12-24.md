# Rural road paint: replace raised checkerboard blocks

In the actual seed `dawn`, near `(-1164.5, 882.5)`, diagonal roads exhibited contiguous sequences of identical yellow squares and scattered identical black rectangular wear marks. This reproduces the reported rectangular road artifacts. The old phase `(i+j)%6` was relative to each 32 m render chunk; in a negative diagonal direction, the sum can stay almost constant, making the dash/gap pattern degenerate.

An audit of 45 generated roadway chunks found 548 old decoration boxes (4,932 height samples). No clipping or offsets above 7 cm were observed: these roads are already graded level. The actual highest paint surface was approximately 5.4 cm above the terrain mesh and its base approximately 2.6 cm above it. This is a cosmetic paint/elevation issue, not a road physics defect.

* Legacy route centreline dashes use the existing generated road points and their tangent. A path owns the phase (one 2.2 × 0.17 m dash per three existing points, nominal 5.1 m spacing), independent of chunk boundaries. No new spatial road index, material or draw pass is introduced.
* The paint and existing cosmetic wear locations are drawn on the actual terrain mesh, with the same terrain triangles and fine scar grid. They are 14 mm and 9 mm above the rendered surface, respectively. Cosmetic wear retains its original seed positions and dark colour, while its tiny orientation and dimensions vary within the previous maximum radius.
* Authored city street patches, bridge decals, real potholes, road cuts, tire tracks and the underlying ground grade/collision remain unchanged. The runway retains the existing marking type but its phase is anchored to the runway rather than the render chunk.

A separate exact before/after comparison across nine real generated chunks matched all 9,801 terrain sample pairs, 202 prop records, 9,216 unrelated ground boxes and 202 wear positions. In four representative road chunks the old raised decals used 131 boxes (1,572 triangle instances); the candidate emitted 599 terrain decal triangles, with 1,209 vertices, no added material/draw pass. Low and High generated identical decal geometry. Two actual crossing dashes were split at chunk boundaries with area error below 4e-13 m². Every tested corner and interior triangle centroid retained the requested clearance from the terrain.

These are deterministic geometry and collision-parity measurements, not an FPS result.

Native Chromium software-WebGL, identical seed, world position, 13:13 daylight, Low quality, 800×580 viewport and 384×278 internal resolution, showed the square markers replaced by directional dashes on both diagonal and horizontal roads. The repetitive black rectangles became small varied wear marks. Both runs completed without page or shader errors. The sampled draw calls were 49/35/49/35 before and 48/34/48/34 after; triangle instances were 75,499/58,399/76,265/58,783 before and 70,735/56,551/71,501/56,935 after. The browser samples are not a physical GPU benchmark or FPS guarantee.

Reproduce with `npx vitest run tests/legacy-road-decals.test.ts` and `DAWN_DIST=... DAWN_CHROMIUM=... DAWN_QUALITY=low DAWN_WIDTH=800 DAWN_HEIGHT=580 DAWN_SHOT=... python tests/legacy-road-decals-browser.py`.
