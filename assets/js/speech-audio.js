export const rate = 16000;

let context;

export async function decodeAudio(bytes, sampleRate = rate) {
  const AudioDecoder = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!AudioDecoder) throw new Error("Audio decoding unavailable");
  const buffer = await new AudioDecoder(1, 1, sampleRate).decodeAudioData(bytes);
  if (buffer.numberOfChannels === 1) return buffer.getChannelData(0);

  const signal = new Float32Array(buffer.length);
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const samples = buffer.getChannelData(channel);
    for (let i = 0; i < samples.length; i++) signal[i] += samples[i] / buffer.numberOfChannels;
  }
  return signal;
}

export async function loadClip(id) {
  const response = await fetch(new URL(`../speech/${id}.flac`, import.meta.url));
  if (!response.ok) throw new Error("Audio unavailable");
  return decodeAudio(await response.arrayBuffer());
}

export function createAudioPlayer() {
  let active;
  return {
    stop() {
      if (active) {
        const player = active;
        active = undefined;
        player.stop();
      }
    },
    async play(signal) {
      this.stop();
      const Audio = window.AudioContext || window.webkitAudioContext;
      context ??= new Audio();
      await context.resume();
      const buffer = context.createBuffer(1, signal.length, rate);
      buffer.copyToChannel(signal, 0);
      const player = context.createBufferSource();
      player.buffer = buffer;
      player.connect(context.destination);
      active = player;
      await new Promise((resolve) => {
        player.addEventListener("ended", () => {
          if (active === player) active = undefined;
          resolve();
        }, { once: true });
        player.start();
      });
    },
  };
}

export function levelDb(signal, start, end) {
  let total = 0;
  let square = 0;
  for (let i = start; i < end; i++) {
    total += signal[i];
    square += signal[i] * signal[i];
  }
  const length = end - start;
  const power = square / length - (total / length) ** 2;
  return 10 * Math.log10(Math.max(1e-10, power));
}

export function addNoise(clean, snr) {
  const power = 10 ** (levelDb(clean, 0, clean.length) / 10);
  let seed = 4098;
  const noise = Float32Array.from(clean, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0xffffffff - 0.5;
  });
  const noisePower = 10 ** (levelDb(noise, 0, noise.length) / 10);
  const gain = Math.sqrt(power / noisePower / 10 ** (snr / 10));
  const noisy = clean.map((sample, index) => sample + noise[index] * gain);
  let peak = 1;
  for (const sample of noisy) peak = Math.max(peak, Math.abs(sample));
  return peak > 1 ? noisy.map((sample) => sample / peak) : noisy;
}
