# Standing vegetation root contact on hills

The flat turf/leaf cards already follow terrain. The normal standing grass, seed-head/wheat and flower cards still used a horizontal root edge at the card's centre height, even on steep slopes. For example, an actual generated grass tuft in seed `dawn`, near `(-876.74, -1069.41)`, was 1.06 m wide: its root samples ranged from 24.9 cm below to 17.45 cm above the visible terrain. This can make the uphill part of the vegetation disappear and the other part appear disconnected.

The root edge now samples both ends and midpoint with the existing shared terrain-triangle sampler. It uses a small atlas-transparent-edge allowance and a bounded midpoint bias over shallow hollows. The same side correction is applied to every vertex on that vertical side, retaining the original per-side blade extension, taper, orientation in X/Z, UVs, artistic normals and shader wind weights. The geometry/plant budgets, number of vertices and draw passes are unchanged. Fern art, trees, already-draped ground mats, and deliberately flattened or vehicle-compressed grass are not altered.

Actual landscape generation audit: six locations (forest slope, marsh, cultivated field, open ground, rural roadside, city shoulder), both Low and High, 5,221 eligible cards / 15,663 root samples. Every original card footprint and budget is retained.

| Root contact diagnostic | Before | After |
| --- | ---: | ---: |
| Samples more than 7 cm above render surface | 154 | 0 |
| Samples more than 20 cm below render surface | 11 | 0 |
| Largest above-surface sample | 17.45 cm | 1.8 cm |
| Deepest root sample | −24.89 cm | −10.94 cm |

Negative values deliberately retain some transparent atlas edge below the surface; the largest negative allowance occurs on tall seed-head cards. This result is for the sampled terrain, not a universal bound on arbitrary excavated cliffs. The midpoint correction is intentionally bounded to avoid over-burying an entire card. Three height samples per eligible card are performed only during the existing chunk mesh rebuild, and use the cache already shared with ground-cover draping. No per-frame shader work or collision changes are introduced.

Run `npx vitest run tests/standing-root-landscape.test.ts tests/ground-drape.test.ts` to reproduce the actual terrain and synthetic planar/hollow geometry tests.

At the exact original problematic tuft, the left/centre/right root deltas changed from −24.89/−3.90/+17.45 cm to −2.36/−2.54/−2.36 cm.

Matched actual High-quality Chromium software-WebGL captures at the uphill location passed both before and after without page or shader errors (800×580 viewport; 576×417 internal). Native draw-call samples retained the same 25/38 alternating pattern; submitted triangle counts remained in the same roughly 50–72k scene range. The top-down screenshot difference is intentionally subtle; the root-contact measurements are the stronger evidence. This does not claim that all vegetation materials or graphics have been solved, or establish FPS on physical hardware.

Native proof: `DAWN_DIST=... DAWN_CHROMIUM=... DAWN_QUALITY=high DAWN_WIDTH=800 DAWN_HEIGHT=580 DAWN_SHOT=... python tests/standing-root-browser.py`.
