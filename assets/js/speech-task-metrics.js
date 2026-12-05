export function normalizeWords(text) {
  return text.toLowerCase().replace(/’/g, "'").match(/[a-z0-9]+(?:'[a-z0-9]+)*/g) ?? [];
}

export function wordErrors(referenceText, hypothesisText) {
  const reference = normalizeWords(referenceText);
  const hypothesis = normalizeWords(hypothesisText);
  const costs = [Uint16Array.from({ length: hypothesis.length + 1 }, (_, index) => index)];
  for (let i = 1; i <= reference.length; i++) {
    const row = new Uint16Array(hypothesis.length + 1);
    row[0] = i;
    for (let j = 1; j <= hypothesis.length; j++) {
      row[j] = Math.min(costs[i - 1][j] + 1, row[j - 1] + 1,
        costs[i - 1][j - 1] + Number(reference[i - 1] !== hypothesis[j - 1]));
    }
    costs.push(row);
  }

  const edits = [];
  const count = { insert: 0, delete: 0, substitute: 0 };
  let i = reference.length;
  let j = hypothesis.length;
  while (i || j) {
    const expected = reference[i - 1];
    const actual = hypothesis[j - 1];
    const cost = costs[i][j];
    if (i && j && cost === costs[i - 1][j - 1] + Number(expected !== actual)) {
      const op = expected === actual ? "match" : "substitute";
      if (op === "substitute") count.substitute++;
      edits.push({ op, expected, actual });
      i--;
      j--;
    } else if (i && cost === costs[i - 1][j] + 1) {
      count.delete++;
      edits.push({ op: "delete", expected });
      i--;
    } else {
      count.insert++;
      edits.push({ op: "insert", actual });
      j--;
    }
  }
  return { ...count, edits: edits.reverse(), wer: reference.length ? costs.at(-1).at(-1) / reference.length : null };
}

export function binaryMetrics(reference, prediction) {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  for (let index = 0; index < reference.length; index++) {
    if (reference[index]) {
      if (prediction[index]) tp++;
      else fn++;
    } else if (prediction[index]) fp++;
  }
  return {
    precision: tp + fp ? tp / (tp + fp) : null,
    recall: tp + fn ? tp / (tp + fn) : null,
    f1: 2 * tp + fp + fn ? 2 * tp / (2 * tp + fp + fn) : null,
  };
}

export function diarizationErrors(intervals, prediction) {
  const cardinality = (mask) => (mask & 1) + ((mask >> 1) & 1);
  let miss = 0;
  let falseAlarm = 0;
  let confusion = 0;
  let total = 0;
  intervals.forEach(({ start, end, speaker }, index) => {
    const duration = end - start;
    const target = cardinality(speaker);
    const estimated = cardinality(prediction[index]);
    const matched = cardinality(speaker & prediction[index]);
    miss += Math.max(0, target - estimated) * duration;
    falseAlarm += Math.max(0, estimated - target) * duration;
    confusion += (Math.min(target, estimated) - matched) * duration;
    total += target * duration;
  });
  return { miss, falseAlarm, confusion, der: total ? (miss + falseAlarm + confusion) / total : null };
}

export function siSdr(reference, signal) {
  const mean = (source) => source.reduce((sum, value) => sum + value, 0) / source.length;
  const refMean = mean(reference);
  const sigMean = mean(signal);
  let refPower = 0;
  let dot = 0;
  for (let i = 0; i < reference.length; i++) {
    const sample = reference[i] - refMean;
    refPower += sample ** 2;
    dot += sample * (signal[i] - sigMean);
  }
  if (!refPower) return null;
  const scale = dot / refPower;
  let residualPower = 0;
  for (let i = 0; i < reference.length; i++) {
    residualPower += (signal[i] - sigMean - scale * (reference[i] - refMean)) ** 2;
  }
  const targetPower = scale ** 2 * refPower;
  if (!targetPower) return residualPower ? -Infinity : null;
  return 10 * Math.log10(targetPower / residualPower);
}
