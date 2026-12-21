import { playerHeight } from "../engine/state";
import { rand } from "../engine/math";
import { world } from "../engine/state";
export function burst(
  x: number,
  y: number,
  z: number,
  color: number,
  count: number,
  speed: number,
) {
  for (let i = 0; i < count; i++) {
    if (world.particles.length >= 450) break;

    world.particles.push({
      x,
      y: y + playerHeight(),
      z,
      vx: rand(-speed, speed),
      vz: rand(-speed, speed),
      vy: rand(1, speed + 1),
      color,
      size: rand(0.07, 0.23),
      life: rand(0.3, 0.9),
    });
  }
}

export function updateParticles(dt: number) {
  for (let i = world.particles.length - 1; i >= 0; i--) {
    let p = world.particles[i];

    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;

    p.vy -= (world.zone === 3 ? -5 : 13) * dt;
    p.life -= dt;

    if (p.y < 0.08) {
      p.y = 0.08;
      p.vy *= -0.28;
      p.vx *= 0.65;
      p.vz *= 0.65;
    }

    if (p.life <= 0) world.particles.splice(i, 1);
  }

  world.tracers = world.tracers.filter((t) => {
    t.life -= dt;
    return t.life > 0;
  });
}

// Игрок
