import { addNoise, createAudioPlayer, levelDb, loadClip, rate } from "./speech-audio.js";
import { binaryMetrics, diarizationErrors, siSdr, wordErrors } from "./speech-task-metrics.js";
import { spectralAttenuation } from "./speech-enhancement.js";

const by = (id) => document.getElementById(id);
const copy = [...document.querySelectorAll("[data-fa]")].map((element) => [element, element.textContent.trim()]);
const links = [...document.querySelectorAll(".st-nav a")];
const cards = [...document.querySelectorAll(".st-card")];
const text = {
  en: {
    title: "Speech Tasks Lab · Speech Processing Academy", taskNav: "Speech tasks",
    loading: "Loading audio…", audioError: "Audio could not be loaded or played. Try again.",
    unavailable: "No local voice is available in this browser.", emptyText: "Enter some text to synthesize.",
    speaking: "Speaking…", stopped: "Playback stopped.", voiceError: "This installed voice could not start.",
    practice: "Practice transcript loaded. Select Score transcript to see its errors.",
    changed: "Select Score transcript to update the alignment.", reference: "Reference",
    match: "Match", substitute: "Substitution", delete: "Deletion", insert: "Insertion",
    silence: "Silence", interval: "Interval", noPitch: "Undetermined",
  },
  fa: {
    title: "آزمایشگاه وظایف گفتار · آکادمی پردازش گفتار", taskNav: "وظایف گفتار",
    loading: "در حال بارگیری صوت…", audioError: "بارگیری یا پخش صوت ممکن نشد. دوباره امتحان کنید.",
    unavailable: "در این مرورگر صدای محلی در دسترس نیست.", emptyText: "متنی برای خواندن وارد کنید.",
    speaking: "در حال خواندن…", stopped: "پخش متوقف شد.", voiceError: "خواندن با این صدا آغاز نشد.",
    practice: "رونویسی تمرینی بارگیری شد. برای دیدن خطاها، «محاسبهٔ خطا» را بزنید.",
    changed: "برای به‌روزرسانی هم‌ترازی، «محاسبهٔ خطا» را بزنید.", reference: "متن مرجع",
    match: "درست", substitute: "جایگزینی", delete: "حذف", insert: "درج",
    silence: "سکوت", interval: "بازهٔ", noPitch: "نامشخص",
  },
};
const alternateTitles = {
  ar: "مهام معالجة الكلام · أكاديمية معالجة الكلام", zh: "语音处理任务 · 语音处理学院",
};
const statusState = new Map();
const signals = new Map();
const audioPlayer = createAudioPlayer();
let playRequest = 0;
const primaryClips = ["2086-149220-0043", "2277-149896-0003"];
let transcriptManifest;
let currentCard;
let currentUtterance;

const language = () => document.documentElement.lang.slice(0, 2);
const t = (key) => (text[language()] ?? text.en)[key] ?? key;

function message(task, key = "", error = false) {
  statusState.set(task, { key, error });
  const control = by(`${task}-status`);
  control.textContent = key ? t(key) : "";
  control.dataset.error = error;
}

function source(id) {
  return new URL(`../speech/${id}.flac`, import.meta.url).href;
}

function clip(id) {
  if (!signals.has(id)) {
    const promise = loadClip(id);
    signals.set(id, promise);
    promise.catch(() => signals.delete(id));
  }
  return signals.get(id);
}

async function play(task, button, signal) {
  if (button.disabled) return;
  button.disabled = true;
  const request = ++playRequest;
  audioPlayer.stop();
  try {
    const samples = await signal();
    if (request === playRequest) await audioPlayer.play(samples);
  } catch {
    if (request === playRequest) message(task, "audioError", true);
  } finally {
    button.disabled = false;
  }
}

function showTask() {
  const active = cards.find((card) => "#" + card.id === location.hash) ?? (location.hash === "#task-labs" && currentCard ? currentCard : cards[0]);
  if (active === currentCard) return;
  const previous = currentCard;
  playRequest++;
  audioPlayer.stop();
  currentCard = active;
  cards.forEach((card) => { card.hidden = card !== active; });
  links.forEach((link) => {
    if (link.hash === "#" + active.id) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
  previous?.querySelectorAll("audio").forEach((player) => player.pause());
  if (previous?.id === "task-tts" && currentUtterance) {
    currentUtterance = undefined;
    window.speechSynthesis?.cancel();
    message("tts");
  }
  const load = lazyLabs[active.id];
  if (load) load();
  if (location.hash === "#" + active.id) {
    active.focus({ preventScroll: true });
    active.scrollIntoView({ block: "start" });
  }
}

function updateText() {
  const lang = language();
  document.title = alternateTitles[lang] ?? t("title");
  for (const [element, english] of copy) {
    element.textContent = element.dataset[lang] ?? english;
  }
  document.querySelector(".st-nav").setAttribute("aria-label", t("taskNav"));
  // The full exercises are available in Persian and English.
  cards.forEach((card) => {
    const title = card.querySelector("h2");
    title.lang = title.dataset[lang] ? document.documentElement.lang : "en";
    title.dir = lang === "ar" || lang === "fa" ? "rtl" : "ltr";
    card.lang = lang === "fa" ? "fa" : "en";
    card.dir = lang === "fa" ? "rtl" : "ltr";
  });
  for (const [task, { key, error }] of statusState) message(task, key, error);
  if (ttsVoices.length === 0) renderVoices();
  if (lastTranscript) showTranscript(lastTranscript);
  if (diaSession) renderDiarization();
  if (prosody) renderProsody();
}

function put(id, value) {
  by(id).textContent = value;
}

function percent(value) {
  return value == null ? "—" : `${(value * 100).toFixed(1)}%`;
}

function bindRange(id, suffix, callback, digits) {
  const range = by(id);
  const refresh = () => {
    put(id + "-value", Number(range.value).toFixed(digits) + suffix);
    callback?.();
  };
  range.addEventListener("input", refresh);
  refresh();
}

const exampleTranscripts = {
  "2086-149220-0043": "What an interesting instrument is the voice",
  "2277-149896-0003": "He thought about his managerial position",
  "7976-105575-0001": "My regiment was in advance",
};
let lastTranscript;
let transcriptRequest = 0;

function showTranscript({ results, reference }) {
  put("asr-wer", percent(results.wer));
  put("asr-sub", results.substitute);
  put("asr-del", results.delete);
  put("asr-ins", results.insert);

  const items = results.edits.map(({ actual, expected, op }) => {
    const token = document.createElement("li");
    token.dataset.op = op;
    token.textContent = op === "substitute" ? `${expected} → ${actual}`
      : op === "insert" ? `+ ${actual}` : op === "delete" ? `− ${expected}` : actual;
    token.setAttribute("aria-label", `${t(op)} · ${token.textContent}`);
    token.title = t(op);
    return token;
  });
  put("asr-reference", `${t("reference")} · ${reference}`);
  const list = by("asr-alignment");
  list.setAttribute("aria-label", `${t("reference")} · ${reference}`);
  list.replaceChildren(...items);
}

function clearTranscript() {
  lastTranscript = undefined;
  for (const id of ["asr-wer", "asr-sub", "asr-del", "asr-ins"]) put(id, "—");
  put("asr-reference", "");
  by("asr-alignment").removeAttribute("aria-label");
  by("asr-alignment").replaceChildren();
}

function changeAsrClip() {
  transcriptRequest++;
  by("asr-audio").src = source(by("asr-clip").value);
  by("asr-hypothesis").value = "";
  clearTranscript();
  message("asr");
}

async function scoreTranscript() {
  const id = by("asr-clip").value;
  const hypothesis = by("asr-hypothesis").value;
  const request = ++transcriptRequest;
  try {
    if (!transcriptManifest) {
      const response = await fetch(new URL("../speech/clips.json", import.meta.url));
      if (!response.ok) throw new Error("Transcript unavailable");
      transcriptManifest = await response.json();
    }
    if (request !== transcriptRequest) return;
    const reference = transcriptManifest[id].text;
    lastTranscript = { results: wordErrors(reference, hypothesis), reference };
    showTranscript(lastTranscript);
    message("asr");
  } catch {
    if (request === transcriptRequest) message("asr", "audioError", true);
  }
}

by("asr-clip").addEventListener("change", changeAsrClip);
by("asr-score").addEventListener("click", scoreTranscript);
by("asr-example").addEventListener("click", () => {
  transcriptRequest++;
  by("asr-hypothesis").value = exampleTranscripts[by("asr-clip").value];
  clearTranscript();
  message("asr", "practice");
});
by("asr-hypothesis").addEventListener("input", () => {
  transcriptRequest++;
  clearTranscript();
  message("asr", "changed");
});
changeAsrClip();

const synthesis = window.speechSynthesis;
let ttsVoices = [];
function renderVoices() {
  const select = by("tts-voice");
  const selected = select.value;
  ttsVoices = synthesis?.getVoices().filter((voice) => voice.localService) ?? [];
  const options = ttsVoices.map((voice) => new Option(`${voice.name} · ${voice.lang}`, voice.voiceURI));
  select.replaceChildren(...(options.length ? options : [new Option(t("unavailable"), "")]));
  const preferred = ttsVoices.find((voice) => voice.voiceURI === selected)
    ?? ttsVoices.find((voice) => voice.lang.startsWith("en") && voice.default)
    ?? ttsVoices.find((voice) => voice.lang.startsWith("en"))
    ?? ttsVoices[0];
  if (preferred) select.value = preferred.voiceURI;
  select.disabled = !options.length;
  by("tts-speak").disabled = !options.length;
}

synthesis?.addEventListener("voiceschanged", renderVoices);
by("tts-speak").addEventListener("click", () => {
  const voice = ttsVoices.find((item) => item.voiceURI === by("tts-voice").value);
  if (!voice) {
    message("tts", "unavailable", true);
    return;
  }
  const input = by("tts-text").value.trim();
  if (!input) {
    message("tts", "emptyText", true);
    return;
  }
  currentUtterance = undefined;
  synthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(input);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  utterance.rate = Number(by("tts-rate").value);
  utterance.pitch = Number(by("tts-pitch").value);
  utterance.onend = () => {
    if (currentUtterance !== utterance) return;
    currentUtterance = undefined;
    message("tts");
  };
  utterance.onerror = () => {
    if (currentUtterance !== utterance) return;
    currentUtterance = undefined;
    message("tts", "voiceError", true);
  };
  currentUtterance = utterance;
  message("tts", "speaking");
  synthesis.speak(utterance);
});
by("tts-stop").addEventListener("click", () => {
  if (!currentUtterance) return;
  currentUtterance = undefined;
  synthesis?.cancel();
  message("tts", "stopped");
});
bindRange("tts-rate", "×", undefined, 1);
bindRange("tts-pitch", "×", undefined, 1);
renderVoices();
function changeTtsExample() {
  by("tts-demo-audio").src = source("tts-" + by("tts-demo").value);
}
by("tts-demo").addEventListener("change", changeTtsExample);
changeTtsExample();

let vadSession;
let vadLoading;
let vadSignal;

async function buildVad() {
  const [a, b] = await Promise.all(primaryClips.map(clip));
  const first = Math.round(rate * .52);
  const second = first + a.length + Math.round(rate * .72);
  const clean = new Float32Array(second + b.length + Math.round(rate * .52));
  clean.set(a, first);
  clean.set(b, second);
  return { clean, spans: [[first, first + a.length], [second, second + b.length]] };
}

function prepareVad() {
  if (vadSession) return Promise.resolve(vadSession);
  if (!vadLoading) {
    message("vad", "loading");
    vadLoading = buildVad().then((data) => {
      vadSession = data;
      updateVad(true);
      message("vad");
      return data;
    }).catch((error) => {
      message("vad", "audioError", true);
      throw error;
    }).finally(() => { vadLoading = undefined; });
  }
  return vadLoading;
}

function updateVad(rebuild = false) {
  if (!vadSession) return;
  if (rebuild || !vadSignal) {
    const noise = by("vad-noise").value;
    vadSignal = noise === "clean" ? vadSession.clean : addNoise(vadSession.clean, Number(noise));
  }
  const threshold = Number(by("vad-threshold").value);
  const frame = rate / 50;
  const levels = [];
  const reference = [];
  const prediction = [];
  for (let i = 0; i + frame <= vadSignal.length; i += frame) {
    const energy = levelDb(vadSignal, i, i + frame);
    levels.push(energy);
    reference.push(vadSession.spans.some(([start, end]) => i + frame / 2 >= start && i + frame / 2 < end));
    prediction.push(energy >= threshold);
  }
  drawVad(levels, reference, prediction, threshold);
  const { precision, recall, f1 } = binaryMetrics(reference, prediction);
  put("vad-precision", percent(precision));
  put("vad-recall", percent(recall));
  put("vad-f1", percent(f1));
}

function drawVad(levels, reference, prediction, threshold) {
  const canvas = by("vad-plot");
  const { width, height } = canvas;
  const ctx = canvas.getContext("2d");
  const bottom = height - 23;
  const top = 29;
  const scale = (db) => Math.max(0, (bottom - top) * (1 + db / 75));
  const stride = width / levels.length;
  ctx.clearRect(0, 0, width, height);
  levels.forEach((value, index) => {
    const x = index * stride;
    const barHeight = scale(value);
    if (reference[index]) {
      ctx.fillStyle = "#b5d3f0";
      ctx.fillRect(x, 8, stride + .2, 8);
    }
    ctx.fillStyle = reference[index] !== prediction[index] ? "#ffb36e" : prediction[index] ? "#7ce3ce" : "#7f9eae";
    ctx.fillRect(x, bottom - barHeight, Math.max(.5, stride - .55), Math.max(barHeight, 1));
  });
  ctx.strokeStyle = "#eaf7fc";
  ctx.setLineDash([6, 3]);
  ctx.beginPath();
  ctx.moveTo(0, bottom - scale(threshold));
  ctx.lineTo(width, bottom - scale(threshold));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#eaf7fc";
  ctx.font = "14px system-ui";
  ctx.textAlign = "left";
  ctx.fillText("0 s", 8, height - 5);
  ctx.textAlign = "right";
  ctx.fillText(`${(levels.length / 50).toFixed(1)} s`, width - 8, height - 5);
}

bindRange("vad-threshold", " dBFS", updateVad, 0);
by("vad-noise").addEventListener("change", () => {
  if (vadSession) updateVad(true);
  else prepareVad().catch(() => {});
});
by("vad-play").addEventListener("click", (event) => play("vad", event.currentTarget, async () => {
  await prepareVad();
  return vadSignal;
}));

let diaSession;
let diaLoading;
let diaLabels;

async function buildDiarization() {
  const first = "2086-149220-0043";
  const second = "2277-149896-0003";
  const third = "2086-149220-0045";
  const [a, b, last] = await Promise.all([first, second, third].map(clip));
  const begin = Math.round(rate * .22);
  const startB = begin + a.length - Math.round(rate * .55);
  const startLast = startB + b.length + Math.round(rate * .40);
  const tail = startLast + last.length + Math.round(rate * .22);
  const mix = new Float32Array(tail);
  for (const [audio, offset] of [[a, begin], [b, startB], [last, startLast]]) {
    audio.forEach((sample, index) => { mix[offset + index] += sample * .53; });
  }
  const boundaries = [0, begin, startB, begin + a.length, startB + b.length, startLast, startLast + last.length, tail];
  const masks = [0, 1, 3, 2, 0, 1, 0];
  return { mix, intervals: masks.map((speaker, index) => ({ start: boundaries[index], end: boundaries[index + 1], speaker })) };
}

function prepareDiarization() {
  if (diaSession) return Promise.resolve(diaSession);
  if (!diaLoading) {
    message("dia", "loading");
    diaLoading = buildDiarization().then((session) => {
      diaSession = session;
      resetDiarization();
      message("dia");
      return session;
    }).catch((error) => {
      message("dia", "audioError", true);
      throw error;
    }).finally(() => { diaLoading = undefined; });
  }
  return diaLoading;
}

function resetDiarization() {
  if (!diaSession) return;
  diaLabels = [0, 1, 1, 2, 2, 2, 0];
  renderDiarization();
}

function renderDiarization() {
  const labels = [t("silence"), "A", "B", "A + B"];
  const intervals = diaSession.intervals;
  const duration = (samples) => `${(samples / rate).toFixed(2)} s`;
  put("dia-axis", `0 s → ${duration(diaSession.mix.length)}`);
  const timeline = intervals.map(({ start, end, speaker }, index) => {
    const element = document.createElement("button");
    element.type = "button";
    element.dataset.speaker = speaker;
    element.style.flexGrow = end - start;
    element.textContent = index + 1;
    element.setAttribute("aria-label", `${t("interval")} ${index + 1} · ${duration(start)}–${duration(end)}`);
    element.addEventListener("click", () => play("dia", element, () => diaSession.mix.subarray(start, end)));
    return element;
  });
  const current = document.activeElement?.dataset.diaIndex;
  const fields = intervals.map((_, index) => {
    const field = document.createElement("label");
    field.className = "st-field";
    const title = document.createElement("span");
    title.textContent = `${t("interval")} ${index + 1}`;
    const choice = document.createElement("select");
    choice.dataset.diaIndex = index;
    choice.append(...labels.map((label, mask) => new Option(label, mask)));
    choice.value = diaLabels[index];
    choice.addEventListener("change", () => {
      diaLabels[index] = Number(choice.value);
      measureDiarization();
    });
    field.append(title, choice);
    return field;
  });
  by("dia-timeline").replaceChildren(...timeline);
  by("dia-controls").replaceChildren(...fields);
  if (current != null) by("dia-controls").querySelector(`[data-dia-index="${current}"]`)?.focus();
  measureDiarization();
}

function measureDiarization() {
  const result = diarizationErrors(diaSession.intervals, diaLabels);
  put("dia-der", percent(result.der));
  const seconds = (value) => `${(value / rate).toFixed(2)} s`;
  put("dia-miss", seconds(result.miss));
  put("dia-fa", seconds(result.falseAlarm));
  put("dia-conf", seconds(result.confusion));
}

by("dia-play").addEventListener("click", (event) =>
  play("dia", event.currentTarget, async () => (await prepareDiarization()).mix));
by("dia-reference").addEventListener("click", () => {
  if (!diaSession) {
    prepareDiarization().then(() => by("dia-reference").click()).catch(() => {});
    return;
  }
  diaLabels = diaSession.intervals.map(({ speaker }) => speaker);
  renderDiarization();
});
by("dia-example").addEventListener("click", () => {
  prepareDiarization().then(resetDiarization).catch(() => {});
});

let prosody;
let prosodyLoading;

async function prepareProsody() {
  if (prosody) return prosody;
  if (!prosodyLoading) {
    message("ser", "loading");
    prosodyLoading = Promise.all([
      clip("2086-149220-0044"),
      import("../../courses/aut-speech2026/kws/dsp.js"),
    ]).then(([signal, { inspect }]) => {
      const pitch = inspect(signal).pitch;
      prosody = { signal, pitch, inspect };
      renderProsody();
      message("ser");
      return prosody;
    }).catch((error) => {
      message("ser", "audioError", true);
      throw error;
    }).finally(() => { prosodyLoading = undefined; });
  }
  return prosodyLoading;
}

function alterProsody() {
  const speed = Number(by("ser-speed").value);
  const gain = 10 ** (Number(by("ser-gain").value) / 20);
  return Float32Array.from({ length: Math.floor(prosody.signal.length / speed) }, (_, index) => {
    const position = index * speed;
    const left = Math.floor(position);
    const a = prosody.signal[left];
    const b = prosody.signal[left + 1] ?? a;
    return (a + (b - a) * (position - left)) * gain;
  });
}

function renderProsody() {
  if (!prosody) return;
  const changed = alterProsody();
  const pitch = (value) => value === null ? t("noPitch") : `${value} Hz`;
  const duration = (signal) => (signal.length / rate).toFixed(2);
  const rms = (signal) => levelDb(signal, 0, signal.length).toFixed(1);
  put("ser-f0", `${pitch(prosody.pitch)} → ${pitch(prosody.inspect(changed).pitch)}`);
  put("ser-duration", `${duration(prosody.signal)} → ${duration(changed)} s`);
  put("ser-level", `${rms(prosody.signal)} → ${rms(changed)} dBFS`);
}

bindRange("ser-speed", "×", renderProsody, 2);
bindRange("ser-gain", " dB", renderProsody, 0);
by("ser-play").addEventListener("click", (event) =>
  play("ser", event.currentTarget, async () => (await prepareProsody()).signal));
by("ser-altered").addEventListener("click", (event) =>
  play("ser", event.currentTarget, async () => {
    await prepareProsody();
    return alterProsody();
  }));

let separation;
let sepLoading;

function prepareSeparation() {
  if (separation) return Promise.resolve(separation);
  if (!sepLoading) {
    message("sep", "loading");
    sepLoading = Promise.all(primaryClips.map(clip)).then(([a, b]) => {
      const length = Math.max(a.length, b.length);
      const full = (signal) => Float32Array.from({ length }, (_, index) => (signal[index] ?? 0) * .5);
      separation = { a: full(a), b: full(b) };
      renderSeparation();
      message("sep");
      return separation;
    }).catch((error) => {
      message("sep", "audioError", true);
      throw error;
    }).finally(() => { sepLoading = undefined; });
  }
  return sepLoading;
}

function mixSeparation() {
  const { a, b } = separation;
  const leak = Number(by("sep-leak").value);
  const assumed = Number(by("sep-assumed").value);
  const first = a.map((sample, index) => sample + leak * b[index]);
  const second = b.map((sample, index) => sample + leak * a[index]);
  const recovered = first.map((sample, index) => (sample - assumed * second[index]) / (1 - assumed ** 2));
  return { a, first, recovered };
}

function renderSeparation() {
  if (!separation) return;
  const { a, first, recovered } = mixSeparation();
  const before = siSdr(a, first);
  const after = siSdr(a, recovered);
  put("sep-before", decibels(before));
  put("sep-after", decibels(after));
  put("sep-delta", decibels(!Number.isFinite(before) && before === after ? 0 : after - before));
}

for (const [id, track] of [["sep-mix", "first"], ["sep-out", "recovered"], ["sep-clean", "a"]]) {
  by(id).addEventListener("click", (event) => play("sep", event.currentTarget, async () => {
    await prepareSeparation();
    const signal = mixSeparation()[track];
    const peak = signal.reduce((maximum, value) => Math.max(maximum, Math.abs(value)), 1);
    return peak > 1 ? signal.map((value) => value / peak) : signal;
  }));
}
bindRange("sep-leak", "", renderSeparation, 2);
bindRange("sep-assumed", "", renderSeparation, 2);

function decibels(value) {
  if (value == null || Number.isNaN(value)) return "—";
  if (value > 100) return "> 100 dB";
  if (value === -Infinity) return "−∞ dB";
  return `${value.toFixed(1)} dB`;
}

let enhancement;
let enhLoading;
let enhancementFrame;

function prepareEnhancement() {
  if (enhancement) return Promise.resolve(enhancement);
  if (!enhLoading) {
    message("enh", "loading");
    enhLoading = clip(primaryClips[0]).then((signal) => {
      const lead = rate / 2;
      const clean = new Float32Array(lead + signal.length);
      clean.set(signal, lead);
      enhancement = { clean, lead };
      renderEnhancement();
      message("enh");
      return enhancement;
    }).catch((error) => {
      message("enh", "audioError", true);
      throw error;
    }).finally(() => { enhLoading = undefined; });
  }
  return enhLoading;
}

function enhancementTracks() {
  const snr = Number(by("enh-snr").value);
  const strength = Number(by("enh-strength").value);
  const { clean, lead } = enhancement;
  const noisy = addNoise(clean, snr);
  const filtered = spectralAttenuation(noisy, lead, strength);
  return { clean, noisy, filtered };
}

function renderEnhancement() {
  if (!enhancement) return;
  const { clean, noisy, filtered } = enhancementTracks();
  const before = siSdr(clean, noisy);
  const after = siSdr(clean, filtered);
  put("enh-before", decibels(before));
  put("enh-after", decibels(after));
  put("enh-delta", decibels(after - before));
}

function scheduleEnhancement() {
  cancelAnimationFrame(enhancementFrame);
  if (enhancement) enhancementFrame = requestAnimationFrame(renderEnhancement);
}

for (const track of ["clean", "noisy", "filtered"]) {
  by("enh-" + track).addEventListener("click", (event) => play("enh", event.currentTarget, async () => {
    await prepareEnhancement();
    return enhancementTracks()[track];
  }));
}
bindRange("enh-snr", " dB", scheduleEnhancement, 0);
bindRange("enh-strength", "", scheduleEnhancement, 1);

const lazyLabs = {
  "task-vad": () => prepareVad().catch(() => {}),
  "task-dia": () => prepareDiarization().catch(() => {}),
  "task-sent": () => prepareProsody().catch(() => {}),
  "task-sep": () => prepareSeparation().catch(() => {}),
  "task-enh": () => prepareEnhancement().catch(() => {}),
};
window.addEventListener("hashchange", showTask);
new MutationObserver(updateText).observe(document.documentElement, { attributeFilter: ["lang"] });
updateText();
showTask();
