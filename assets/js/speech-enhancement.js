import { fft } from "./speech-fft.js";

const frameLength = 512;
const hop = 256;
const window = Float64Array.from({ length: frameLength }, (_, index) =>
  .5 - .5 * Math.cos(2 * Math.PI * index / frameLength));

export function spectralAttenuation(signal, noiseEnd, strength) {
  if (strength === 0) return signal;
  const noise = new Float64Array(frameLength);
  const real = new Float64Array(frameLength);
  const imag = new Float64Array(frameLength);

  function transform(start) {
    for (let i = 0; i < frameLength; i++) real[i] = (signal[start + i] ?? 0) * window[i];
    imag.fill(0);
    fft(real, imag);
  }

  let profileFrames = 0;
  for (let start = 0; start + frameLength <= noiseEnd; start += hop) {
    transform(start);
    for (let i = 0; i < frameLength; i++) noise[i] += real[i] ** 2 + imag[i] ** 2;
    profileFrames++;
  }
  if (!profileFrames) return signal;
  for (let i = 0; i < frameLength; i++) noise[i] /= profileFrames;

  const output = new Float32Array(signal.length);
  const weights = new Float32Array(signal.length);
  for (let start = -hop; start < signal.length; start += hop) {
    transform(start);
    for (let i = 0; i < frameLength; i++) {
      const power = real[i] ** 2 + imag[i] ** 2;
      const gain = Math.sqrt(Math.max(.015, 1 - strength * noise[i] / Math.max(1e-12, power)));
      real[i] *= gain;
      imag[i] *= -gain;
    }
    // Conjugating before the forward FFT computes the real part of the unscaled inverse.
    fft(real, imag);
    for (let i = Math.max(0, -start); i < frameLength && start + i < signal.length; i++) {
      const position = start + i;
      output[position] += real[i] * window[i] / frameLength;
      weights[position] += window[i] ** 2;
    }
  }
  for (let i = 0; i < output.length; i++) output[i] /= weights[i];
  return output;
}
