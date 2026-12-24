# Vehicle streaming at slow display cadences

The collision ring was already mandatory, but high-speed diagonal movement reduced the lookahead window: the predicted path was capped to 31.9 m, regardless of axis. When the display cadence is slow, optional generation has fewer opportunities to prepare the next collision ring. A separate floating-point threshold could also skip a scheduled 0.2 s optional stage.

The change caps the predicted grid cell to one neighbour on each axis rather than capping the path length. The 2.5 s high-speed lookahead can cover both pending edges while retaining the existing six-extra-chunk limit. A small tolerance removes floating-point deadline misses. Collision generation, prioritisation of urgent visible work and the per-frame optional work budget remain unchanged.

The same actual generated-world scheduler workload (stub GPU resources, 60 Hz position substeps) measured:

| Route / display interval | Forced loads before | Forced loads after | Urgent paints before→after |
| --- | ---: | ---: | --- |
| City diagonal, 200 ms | 9 | 7 | 1→0 |
| Forest diagonal, 200 ms | 16 | 13 | 0→0 |
| Forest straight, 200 ms | 4 | 3 | 0→0 |
| Forest diagonal, 100 ms | 1 | 1 | 0→0 |
| Slow straight, 200 ms | 0 | 0 | 0→0 |
| Forest diagonal, 33.3 ms | 0 | 0 | 0→0 |
| Total | 31 | 24 | 1→0 |

Every sampled frame retained all nine mandatory chunks and at most fifteen total, with at most one speculative generation or optional paint operation. Forced loads decreased by 7 (22.6%) in this controlled workload. This does not imply a corresponding FPS or whole-game latency improvement on physical hardware. The test deliberately contains no rendering performance or real driving physics claim.

Run `npx vitest run tests/chunk-streaming.test.ts tests/highspeed-stream-runtime.test.ts` to reproduce the bounds and scheduler regression.

The normal 30 Hz workload also performed exactly 24 speculative generations and 24 optional paints before and after the change. A native Chromium software-WebGL run in Low quality drove the actual seed `dawn` pickup from (580, −121), with real W and brake events on a clear diagonal. The candidate saved 73.81 m travel, effectively zero cross-track displacement, 160/160 vehicle health and no page or shader errors. The pre-change native route reached the same vicinity and was screenshotted, but the post-drive baseline menu check timed out, so no complete baseline save or native timing comparison is asserted.
