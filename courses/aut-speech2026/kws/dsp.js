export const commands = ["up", "down", "left", "right", "khalooei", "amirkabir", "iran"];
export const sampleRate = 16000;
export const maxSeconds = 6;
export const templateLimit = 5;

const frameSize = 400;
const hop = 160;
const fftSize = 512;
const melCount = 24;
const coefficients = 12;
const mel = (hz) => 2595 * Math.log10(1 + hz / 700);
const edges = Array.from({ length: melCount + 2 }, (_, index) =>
  mel(80) + (mel(7600) - mel(80)) * index / (melCount + 1));
const filters = edges.slice(1, -1).map((center, index) => {
  const bins = [];
  for (let bin = 1; bin <= fftSize / 2; bin++) {
    const frequency = mel(bin * sampleRate / fftSize);
    const weight = Math.min(
      (frequency - edges[index]) / (center - edges[index]),
      (edges[index + 2] - frequency) / (edges[index + 2] - center),
    );
    if (weight > 0) bins.push([bin, weight]);
  }
  return bins;
});
const cosine = Array.from({ length: coefficients }, (_, index) =>
  filters.map((_, band) => Math.cos(Math.PI * (index + 1) * (band + 0.5) / melCount)));
const window = Float32Array.from({ length: frameSize }, (_, index) =>
  0.54 - 0.46 * Math.cos(2 * Math.PI * index / (frameSize - 1)));

function rms(signal, start, size) {
  let sum = 0;
  let squareSum = 0;
  for (let i = start; i < start + size; i++) {
    sum += signal[i];
    squareSum += signal[i] ** 2;
  }
  return Math.sqrt(Math.max(0, squareSum / size - (sum / size) ** 2));
}

function fftPower(real) {
  const imag = new Float64Array(fftSize);
  for (let i = 1, j = 0; i < fftSize; i++) {
    let bit = fftSize >> 1;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) [real[i], real[j]] = [real[j], real[i]];
  }
  for (let size = 2; size <= fftSize; size *= 2) {
    for (let offset = 0; offset < size / 2; offset++) {
      const angle = -2 * Math.PI * offset / size;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      for (let i = offset; i < fftSize; i += size) {
        const j = i + size / 2;
        const x = real[j] * cos - imag[j] * sin;
        const y = real[j] * sin + imag[j] * cos;
        real[j] = real[i] - x;
        imag[j] = imag[i] - y;
        real[i] += x;
        imag[i] += y;
      }
    }
  }
  return real.subarray(0, fftSize / 2 + 1).map((value, index) => value ** 2 + imag[index] ** 2);
}

function mfcc(signal, start) {
  const frame = new Float64Array(fftSize);
  for (let i = 0; i < frameSize; i++) {
    const at = start + i;
    frame[i] = (signal[at] - 0.97 * (signal[at - 1] ?? 0)) * window[i];
  }
  const power = fftPower(frame);
  const energies = filters.map((bins) =>
    Math.log(1e-8 + bins.reduce((sum, [bin, weight]) => sum + power[bin] * weight, 0)));
  return Float32Array.from(cosine, (basis) =>
    energies.reduce((sum, energy, index) => sum + energy * basis[index], 0) * Math.sqrt(2 / melCount));
}

function estimatePitch(signal, peak) {
  const pitches = [];
  const pitchRate = sampleRate / 2;
  const minLag = Math.floor(pitchRate / 400);
  const maxLag = Math.ceil(pitchRate / 65);
  const compare = 200;
  const size = 2 * (compare + maxLag);
  const difference = new Float32Array(maxLag + 1);
  let voicedCandidates = 0;
  for (let start = 0; start + size <= signal.length; start += 320) {
    if (rms(signal, start, size) < Math.max(0.002, peak * 0.13)) continue;
    voicedCandidates++;
    let cumulative = 0;
    for (let lag = 1; lag <= maxLag; lag++) {
      let sum = 0;
      for (let i = 0; i < compare; i++) {
        const a = start + i * 2;
        const b = a + lag * 2;
        sum += ((signal[a] + signal[a + 1] - signal[b] - signal[b + 1]) / 2) ** 2;
      }
      cumulative += sum;
      difference[lag] = cumulative ? sum * lag / cumulative : 1;
    }
    for (let lag = minLag; lag < maxLag; lag++) {
      if (difference[lag] >= 0.17) continue;
      while (lag < maxLag && difference[lag + 1] < difference[lag]) lag++;
      pitches.push(pitchRate / lag);
      break;
    }
  }
  if (pitches.length < 4 || pitches.length / voicedCandidates < 0.28) return null;
  pitches.sort((a, b) => a - b);
  const middle = pitches.length >> 1;
  return Math.round((pitches[middle] + pitches[Math.floor((pitches.length - 1) / 2)]) / 2);
}

export function inspect(signal, { measurePitch = true } = {}) {
  const energies = [];
  for (let start = 0; start + frameSize <= signal.length; start += hop) {
    energies.push(rms(signal, start, frameSize));
  }
  const peak = Math.max(0, ...energies);
  if (peak < 0.0025) return { frames: [], pitch: null, status: "silence" };
  const floor = [...energies].sort((a, b) => a - b)[Math.floor(energies.length * 0.15)];
  const threshold = Math.max(0.002, peak * 0.075, Math.min(peak * 0.32, floor * 2.2));
  let first = energies.findIndex((energy) => energy >= threshold);
  let last = energies.findLastIndex((energy) => energy >= threshold);
  if (last - first < 8) return { frames: [], pitch: null, status: "silence" };
  first = Math.max(0, first - 3);
  last = Math.min(energies.length - 1, last + 3);
  const pitch = measurePitch ? estimatePitch(signal.subarray(first * hop, last * hop + frameSize), peak) : null;
  if (last - first > 280) return { frames: [], pitch, status: "longSpeech" };
  const frames = Array.from({ length: last - first + 1 }, (_, index) => mfcc(signal, (first + index) * hop));
  return { frames, pitch, status: "speech" };
}

function frameDistance(first, second) {
  let sum = 0;
  for (let index = 0; index < coefficients; index++) {
    sum += (first[index] - second[index]) ** 2 / (1 + index * 0.13);
  }
  return Math.sqrt(sum / coefficients);
}

function dtw(first, second) {
  let previous = new Float64Array(second.length + 1).fill(Infinity);
  let current = previous.slice();
  const band = Math.max(10, Math.ceil(second.length * 0.32));
  previous[0] = 0;
  for (let i = 1; i <= first.length; i++) {
    current.fill(Infinity);
    const center = Math.round(i * second.length / first.length);
    for (let j = Math.max(1, center - band); j <= Math.min(second.length, center + band); j++) {
      const distance = frameDistance(first[i - 1], second[j - 1]);
      current[j] = Math.min(
        previous[j - 1] + 2 * distance,
        previous[j] + distance + 0.08,
        current[j - 1] + distance + 0.08,
      );
    }
    [current, previous] = [previous, current];
  }
  return previous[second.length] / (first.length + second.length)
    + 0.35 * Math.abs(Math.log(first.length / second.length));
}

export function classify(frames, references, negatives = [], { maxDistance = 1.8, minGap = 0.1 } = {}) {
  const ranks = commands.map((command) => {
    const distances = (references.get(command) ?? []).map((reference) => dtw(frames, reference));
    return { command, distance: Math.min(Infinity, ...distances) };
  }).filter(({ distance }) => Number.isFinite(distance)).sort((a, b) => a.distance - b.distance);
  const [best, next] = ranks;
  const gap = best && next ? next.distance - best.distance : null;
  if (!best || best.distance > maxDistance || (gap !== null && gap < minGap)) {
    return { command: "unknown", ranks, gap };
  }
  const matchesNegative = negatives.some((reference) => dtw(frames, reference) < best.distance);
  return { command: matchesNegative ? "unknown" : best.command, ranks, gap };
}

export function pitchLabel(pitch) {
  if (pitch === null || (pitch >= 155 && pitch <= 185)) return "uncertain";
  return pitch < 155 ? "masculine" : "feminine";
}
