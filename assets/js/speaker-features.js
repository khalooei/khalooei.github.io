import { levelDb, rate } from "./speech-audio.js";
import { fft } from "./speech-fft.js";

const frameLength = 400;
const frameShift = 160;
const fftSize = 512;
const melBins = 80;
const epsilon = 1.1920928955078125e-7;
const mel = (frequency) => 1127 * Math.log1p(frequency / 700);
const low = mel(20);
const step = (mel(rate / 2) - low) / (melBins + 1);
const window = Float32Array.from({ length: frameLength }, (_, index) =>
  0.54 - 0.46 * Math.cos(2 * Math.PI * index / (frameLength - 1)));
const filters = Array.from({ length: melBins }, (_, band) => {
  const bins = [];
  for (let bin = 0; bin < fftSize / 2; bin++) {
    const weight = 1 - Math.abs((mel(bin * rate / fftSize) - low) / step - band - 1);
    if (weight > 0) bins.push([bin, weight]);
  }
  return bins;
});

export function logMel(signal) {
  const frames = 1 + Math.floor((signal.length - frameLength) / frameShift);
  if (frames < 1) throw new Error("Audio is shorter than one frame");
  const data = new Float32Array(frames * melBins);
  const means = new Float64Array(melBins);
  const real = new Float64Array(fftSize);
  const imag = new Float64Array(fftSize);
  const power = new Float64Array(fftSize / 2);

  for (let frame = 0; frame < frames; frame++) {
    const start = frame * frameShift;
    let mean = 0;
    for (let i = 0; i < frameLength; i++) mean += signal[start + i] * 32768;
    mean /= frameLength;
    let previous = signal[start] * 32768 - mean;
    for (let i = 0; i < frameLength; i++) {
      const input = signal[start + i] * 32768 - mean;
      real[i] = (input - 0.97 * previous) * window[i];
      previous = input;
    }
    real.fill(0, frameLength);
    imag.fill(0);
    fft(real, imag);
    for (let bin = 0; bin < power.length; bin++) power[bin] = real[bin] ** 2 + imag[bin] ** 2;

    for (let band = 0; band < melBins; band++) {
      let energy = 0;
      for (const [bin, weight] of filters[band]) energy += power[bin] * weight;
      const value = Math.log(Math.max(energy, epsilon));
      data[frame * melBins + band] = value;
      means[band] += value;
    }
  }
  for (let i = 0; i < data.length; i++) data[i] -= means[i % melBins] / frames;
  return { data, dimensions: [1, frames, melBins] };
}

export function prepareClip(signal) {
  const hop = rate / 50;
  if (signal.length < rate * 1.5) throw new Error("short");
  if (signal.length > rate * 20) throw new Error("long");
  const levels = [];
  for (let start = 0; start + hop <= signal.length; start += hop) {
    levels.push(levelDb(signal, start, start + hop));
  }
  levels.sort((a, b) => a - b);
  const typicalPeak = levels[Math.floor(levels.length * .95)];
  const threshold = Math.max(-55, typicalPeak - 30);
  const activity = levels.filter((level) => level >= threshold).length * hop / rate;
  if (typicalPeak < -52 || activity < 1) throw new Error("quiet");
  if (typicalPeak - levels[Math.floor(levels.length * .05)] < 5) throw new Error("quiet");
  return signal;
}

export function cosine(a, b) {
  if (!a.length || a.length !== b.length) throw new Error("Embedding sizes differ");
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] ** 2;
    normB += b[i] ** 2;
  }
  const score = dot / Math.sqrt(normA * normB);
  if (!Number.isFinite(score)) throw new Error("Invalid embedding");
  return Math.max(-1, Math.min(1, score));
}

export function operatingPoint(trials, threshold) {
  let misses = 0;
  let targets = 0;
  let falseAlarms = 0;
  let impostors = 0;
  for (const trial of trials) {
    if (trial.same) {
      targets++;
      if (trial.score < threshold) misses++;
    } else {
      impostors++;
      if (trial.score >= threshold) falseAlarms++;
    }
  }
  return { misses, targets, falseAlarms, impostors };
}
