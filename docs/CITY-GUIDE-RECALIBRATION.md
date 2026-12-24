# Opening navigation profile recalibration

The office accessibility change (desk offset +1.5 m → −1.0 m) moved the
interaction marker away from crates. The route guide still used the
profile fitted to the earlier office routes. Keep the accessible marker;
recalibrate the guide rather than weakening the deterministic optimizer test.

A causal rerun on the same generated city geometry replaced only the
office marker offset with the former one. Across the six original seeds,
36 of 60 route polylines changed (six per seed). The old marker restored
the former exact winner (13 m lookahead, 10 m reconnect threshold, 29 m
ribbon). The current marker instead favours 11.5 / 12 / 29 m.

| Route set | Former guide score | Recalibrated guide score | Evaluations per profile |
|---|---:|---:|---:|
| Original six seeds, old desk positions | 6.6100024 | 7.2577519 | 432 |
| Original six seeds, current desk positions | 8.7025135 | 8.3212834 | 432 |
| Additional seeds winter, lake, birch, volga, current positions | 10.4046454 | 9.5503797 | 288 |

Lower is better for the existing heuristic. The 1,000-profile search
and scoring remain unchanged. The additional seed comparison evaluates
the two preselected profiles; it does not fit another winner. Both profiles
had zero route-length/reconnect violations in every group. A focused
regression checks near/far reconnect thresholds, a bounded route ribbon,
the goal, and the earliest visit to a repeated intersection.

This is deterministic route geometry/heuristic evidence, not a count of
played sessions, a collision-avoidance guarantee, or a hardware performance claim.
