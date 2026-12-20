import { world } from "../engine/state";
export function sound(
  freq: number,
  duration: number,
  volume = 0.08,
  type: OscillatorType = "square",
) {
  if (!world.audio || world.muted) return;

  const oscillator = world.audio.createOscillator();
  const gain = world.audio.createGain();

  oscillator.type = type;

  oscillator.frequency.setValueAtTime(freq, world.audio.currentTime);

  oscillator.frequency.exponentialRampToValueAtTime(
    Math.max(15, freq * 0.25),
    world.audio.currentTime + duration,
  );

  gain.gain.setValueAtTime(volume, world.audio.currentTime);

  gain.gain.exponentialRampToValueAtTime(
    0.001,
    world.audio.currentTime + duration,
  );

  oscillator.connect(gain);
  gain.connect(world.audio.destination);

  oscillator.start();
  oscillator.stop(world.audio.currentTime + duration);
}

export function noise(duration: number, volume: number) {
  if (!world.audio || world.muted) return;

  const size = Math.floor(world.audio.sampleRate * duration);

  const buffer = world.audio.createBuffer(1, size, world.audio.sampleRate);

  const data = buffer.getChannelData(0);

  for (let i = 0; i < size; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / size, 3);
  }

  const src = world.audio.createBufferSource();
  const gain = world.audio.createGain();

  src.buffer = buffer;
  gain.gain.value = volume;

  src.connect(gain);
  gain.connect(world.audio.destination);
  src.start();
}

// Бесконечный мир
