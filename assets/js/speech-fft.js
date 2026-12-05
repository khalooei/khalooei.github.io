export function fft(real, imag) {
  const sizeLimit = real.length;
  for (let i = 1, flip = 0; i < sizeLimit; i++) {
    let bit = sizeLimit >> 1;
    while (flip & bit) {
      flip ^= bit;
      bit >>= 1;
    }
    flip ^= bit;
    if (i < flip) {
      [real[i], real[flip]] = [real[flip], real[i]];
      [imag[i], imag[flip]] = [imag[flip], imag[i]];
    }
  }
  for (let size = 2; size <= sizeLimit; size *= 2) {
    for (let offset = 0; offset < size / 2; offset++) {
      const angle = -2 * Math.PI * offset / size;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      for (let i = offset; i < sizeLimit; i += size) {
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
}
