import { classify, commands, inspect, maxSeconds, pitchLabel, sampleRate, templateLimit } from "./dsp.js";

const words = {
  en: {
    ready: "Ready", loading: "Loading", recording: "Recording", analyzing: "Analyzing", playing: "Playing",
    allowMic: "Allow microphone access to start recording.", recordingHint: "Say one command now. Recording stops after 3 seconds.",
    stop: "Stop recording", record: "Record command", train: "Record example",
    noMic: "Microphone recording needs a compatible browser on HTTPS or localhost. You can still select a file.",
    permission: "Microphone access was denied. Allow it in your browser or select an audio file.",
    missingMic: "No available microphone was found. Check your audio input or select a file.",
    captureError: "Recording could not be completed. Try again or select a file.",
    decodeError: "This audio could not be opened. Try a WAV, MP3 or FLAC file.",
    largeFile: "Choose an audio file under 12 MB.", longFile: "Choose an audio clip up to 6 seconds.",
    assetsError: "The bundled samples could not be loaded. Reload the page and try again.",
    emptyRanks: "Distances appear after analysis.", silence: "Silence", unknown: "Unknown",
    silenceHint: "No clear speech was detected. Move closer to the microphone or try a clearer clip.",
    longSpeech: "More than about 2.8 seconds of activity were detected. Try a clip with one isolated word.",
    rejected: "Rejected: no close, unambiguous match among the seven commands.",
    accepted: "Command recognized.", playFailed: "Audio was analyzed. The browser could not play the sample.",
    masculine: "Masculine-sounding", feminine: "Feminine-sounding", uncertain: "Uncertain",
    count: "{n} of {max} examples for {word}", added: "Example added for {word}.",
    full: "This command has reached the example limit.", cleared: "Your examples were cleared.",
    hello: "hello · outside vocabulary", bright: "bright · outside vocabulary", download: "download · outside vocabulary", quiet: "Silence",
  },
  fa: {
    ready: "آماده", loading: "در حال بارگذاری", recording: "در حال ضبط", analyzing: "در حال تحلیل", playing: "در حال پخش",
    allowMic: "برای شروع، به مرورگر اجازهٔ دسترسی به میکروفون بدهید.", recordingHint: "اکنون یک فرمان بگویید. ضبط بعد از ۳ ثانیه متوقف می‌شود.",
    stop: "توقف ضبط", record: "ضبط فرمان", train: "ضبط نمونه",
    noMic: "ضبط میکروفون به مرورگر سازگار و HTTPS یا localhost نیاز دارد. می‌توانید فایل صوتی انتخاب کنید.",
    permission: "دسترسی به میکروفون رد شد. آن را در مرورگر فعال کنید یا فایل صوتی انتخاب کنید.",
    missingMic: "میکروفون در دسترس پیدا نشد. ورودی صدا را بررسی کنید یا فایل صوتی انتخاب کنید.",
    captureError: "ضبط کامل نشد. دوباره تلاش کنید یا فایل صوتی انتخاب کنید.",
    decodeError: "فایل صوتی باز نشد. یک فایل WAV، MP3 یا FLAC امتحان کنید.",
    largeFile: "فایل صوتی باید کمتر از ۱۲ مگابایت باشد.", longFile: "یک قطعهٔ صوتی حداکثر ۶ ثانیه‌ای انتخاب کنید.",
    assetsError: "نمونه‌های آماده بارگیری نشدند. صفحه را دوباره بار کنید.",
    emptyRanks: "فاصله‌ها پس از تحلیل نمایش داده می‌شوند.", silence: "سکوت", unknown: "ناشناخته",
    silenceHint: "گفتار واضحی پیدا نشد. به میکروفون نزدیک‌تر شوید یا قطعهٔ واضح‌تری امتحان کنید.",
    longSpeech: "بیش از حدود ۲٫۸ ثانیه فعالیت صوتی پیدا شد. قطعه‌ای با یک واژهٔ جداگانه امتحان کنید.",
    rejected: "رد شد. هیچ‌یک از هفت فرمان به‌اندازهٔ کافی نزدیک و متمایز نبود.",
    accepted: "فرمان تشخیص داده شد.", playFailed: "صوت تحلیل شد. مرورگر نتوانست نمونه را پخش کند.",
    masculine: "مردانه‌صدا", feminine: "زنانه‌صدا", uncertain: "نامطمئن",
    count: "{n} از {max} نمونه برای {word}", added: "نمونهٔ {word} اضافه شد.",
    full: "تعداد نمونه‌های این فرمان به سقف رسیده است.", cleared: "نمونه‌های شما پاک شدند.",
    hello: "hello · خارج از واژگان", bright: "bright · خارج از واژگان", download: "download · خارج از واژگان", quiet: "سکوت",
  },
};

const $ = (id) => document.getElementById(id);
const audioContext = window.AudioContext || window.webkitAudioContext;
const offlineContext = window.OfflineAudioContext || window.webkitOfflineAudioContext;
const canvas = $("waveform");
const graphics = canvas.getContext("2d");
const personal = new Map(commands.map((command) => [command, []]));
const demoLabels = [...commands, "hello", "bright", "download", "silence"];
const staticCopy = [...document.querySelectorAll("[data-en]")].map((element) => [element, element.textContent]);
const storedLang = document.cookie.match(/(?:^|; )academy_lang=(fa|en)(?:;|$)/)?.[1];
let lang = storedLang || "fa";
let phase = "ready";
let recording = null;
let pendingTarget = "";
let lastSignal = null;
let lastResult = null;
let referenceRequest;
let demoContext;
let studioMessage = ["", {}, false];
let calibrationMessage = ["", {}, false];

function t(key, vars = {}) {
  return (words[lang][key] ?? key).replace(/\{(\w+)\}/g, (_, name) => vars[name]);
}

function displayMessage(element, [key, vars, error]) {
  element.textContent = t(key, vars);
  element.dataset.error = error;
}

function status(key = "", { target = "", vars = {}, error = false } = {}) {
  if (target) {
    calibrationMessage = [key, vars, error];
    displayMessage($("calibration-status"), calibrationMessage);
  } else {
    studioMessage = [key, vars, error];
    displayMessage($("status"), studioMessage);
  }
}

function syncControls() {
  const active = phase !== "ready";
  const capturing = phase === "recording";
  const calibrating = Boolean(pendingTarget);
  $("signal").dataset.mode = phase;
  $("signal-text").textContent = t(phase);
  $("record").disabled = active && (!capturing || calibrating);
  $("train").disabled = active ? !capturing || !calibrating : personal.get($("target").value).length >= templateLimit;
  $("record").classList.toggle("is-recording", capturing && !calibrating);
  $("train").classList.toggle("is-recording", capturing && calibrating);
  $("record-text").textContent = t(capturing && !calibrating ? "stop" : "record");
  $("train-text").textContent = t(capturing && calibrating ? "stop" : "train");
  for (const id of ["upload", "demo", "run-demo", "target"]) $(id).disabled = active;
  $("reset").disabled = active || ![...personal.values()].some((items) => items.length);
  const target = $("target").value;
  $("counts").textContent = t("count", { n: personal.get(target).length, max: templateLimit, word: target });
}

function setPhase(value, target = "") {
  phase = value;
  pendingTarget = target;
  syncControls();
}

function renderResult() {
  const { command, pitch, ranks } = lastResult ?? {};
  const headline = $("keyword");
  headline.textContent = command ? t(command) : "—";
  headline.dir = commands.includes(command) ? "ltr" : "auto";
  $("voice-label").textContent = lastResult ? t(pitchLabel(pitch)) : "—";
  $("pitch").textContent = pitch ? `${pitch} Hz` : "—";
  document.querySelectorAll("[data-command]").forEach((tag) =>
    tag.classList.toggle("detected", tag.dataset.command === command));
  const list = $("rank");
  list.replaceChildren();
  if (!ranks?.length) {
    const item = document.createElement("li");
    item.className = "empty";
    item.textContent = t("emptyRanks");
    list.append(item);
    return;
  }
  const visible = ranks.slice(0, 3);
  const max = Math.max(2.5, ...visible.map(({ distance }) => distance));
  visible.forEach(({ command: label, distance }) => {
    const item = document.createElement("li");
    const word = document.createElement("span");
    word.textContent = label;
    const bar = document.createElement("meter");
    bar.max = max;
    bar.value = distance;
    bar.setAttribute("aria-hidden", "true");
    const value = document.createElement("span");
    value.className = "distance";
    value.textContent = distance.toFixed(2);
    item.dir = "ltr";
    item.append(word, bar, value);
    list.append(item);
  });
}

function localize() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "en" ? "ltr" : "rtl";
  document.title = lang === "en" ? "Keyword Spotting Lab | AUT Speech 2026" : "آزمایشگاه تشخیص کلیدواژه | AUT Speech 2026";
  document.querySelector("nav").setAttribute("aria-label", lang === "en" ? "Navigation" : "راهبری");
  document.querySelector(".commands").setAttribute("aria-label", lang === "en" ? "Keywords" : "کلیدواژه‌ها");
  $("language").lang = lang === "en" ? "fa" : "en";
  $("language").textContent = lang === "en" ? "فارسی" : "English";
  staticCopy.forEach(([element, persian]) => {
    if (element.isConnected) element.textContent = lang === "en" ? element.dataset.en : persian;
  });
  const selected = $("demo").value;
  $("demo").replaceChildren(...demoLabels.map((label) => new Option(t(label === "silence" ? "quiet" : label), label)));
  $("demo").value = selected || commands[0];
  displayMessage($("status"), studioMessage);
  displayMessage($("calibration-status"), calibrationMessage);
  renderResult();
  syncControls();
}

function draw(signal = lastSignal, live = false) {
  const { width, height } = canvas;
  graphics.clearRect(0, 0, width, height);
  graphics.strokeStyle = "#2b4052";
  graphics.lineWidth = 1;
  graphics.beginPath();
  for (let x = 0; x <= width; x += width / 16) {
    graphics.moveTo(x, 0);
    graphics.lineTo(x, height);
  }
  for (let y = 0; y <= height; y += height / 4) {
    graphics.moveTo(0, y);
    graphics.lineTo(width, y);
  }
  graphics.stroke();
  graphics.strokeStyle = live ? "#f5a9a0" : "#a8eba4";
  graphics.lineWidth = 1.45;
  graphics.beginPath();
  const middle = height / 2;
  for (let x = 0; x < width; x += 2) {
    const start = Math.floor(x * (signal?.length ?? 0) / width);
    const end = Math.floor((x + 2) * (signal?.length ?? 0) / width);
    let low = 0;
    let high = 0;
    for (let i = start; i < end; i++) {
      low = Math.min(low, signal[i]);
      high = Math.max(high, signal[i]);
    }
    graphics.moveTo(x, middle - high * middle * .92);
    graphics.lineTo(x, middle + low * -middle * .92 + 1);
  }
  graphics.stroke();
}

async function decode(buffer) {
  if (!offlineContext) throw new Error("Audio decoding unavailable");
  const decoded = await new offlineContext(1, 1, sampleRate).decodeAudioData(buffer);
  if (decoded.numberOfChannels === 1) return decoded.getChannelData(0);
  const mixed = new Float32Array(decoded.length);
  for (let channel = 0; channel < decoded.numberOfChannels; channel++) {
    const samples = decoded.getChannelData(channel);
    for (let i = 0; i < samples.length; i++) mixed[i] += samples[i] / decoded.numberOfChannels;
  }
  return mixed;
}

async function loadSamples() {
  const [index, audio] = await Promise.all([fetch("samples.json"), fetch("samples.flac")]);
  if (!index.ok || !audio.ok) throw new Error("Samples unavailable");
  const [manifest, signal] = await Promise.all([index.json(), audio.arrayBuffer().then(decode)]);
  const references = new Map(commands.map((command) => [command, []]));
  const demos = new Map();
  const negatives = [];
  for (const { label, group, start, length } of manifest.clips) {
    const begin = Math.round(start * sampleRate / manifest.rate);
    const end = Math.round((start + length) * sampleRate / manifest.rate);
    const clip = signal.subarray(begin, end);
    if (group === "reference" || group === "negative") {
      const { frames } = inspect(clip, { measurePitch: false });
      if (group === "negative") negatives.push(frames);
      else references.get(label).push(frames);
    }
    if (group === "practice") demos.set(label, clip);
  }
  return { references, negatives, demos };
}

function getSamples() {
  referenceRequest ??= loadSamples().catch((error) => {
    referenceRequest = null;
    throw error;
  });
  return referenceRequest;
}

function showSignal(signal) {
  lastSignal = signal;
  $("duration").textContent = `${((signal?.length ?? 0) / sampleRate).toFixed(2)} s`;
  draw();
}

function clearResult() {
  lastResult = null;
  renderResult();
  showSignal(null);
}

async function analyze(signal, target = "") {
  if (signal.length > sampleRate * maxSeconds) {
    status("longFile", { target, error: true });
    return;
  }
  if (!target) showSignal(signal);
  const { frames, pitch, status: quality } = inspect(signal, { measurePitch: !target });
  if (quality !== "speech") {
    if (!target) {
      lastResult = { command: quality === "silence" ? "silence" : "unknown", pitch };
      renderResult();
    }
    status(quality === "silence" ? "silenceHint" : quality, { target });
    return;
  }
  if (target) {
    const templates = personal.get(target);
    if (templates.length >= templateLimit) {
      status("full", { target });
      return;
    }
    templates.push(frames);
    status("added", { target, vars: { word: target } });
    return;
  }
  let bundled;
  try {
    bundled = await getSamples();
  } catch {
    lastResult = { pitch };
    renderResult();
    status("assetsError", { error: true });
    return;
  }
  const references = new Map(commands.map((command) => [
    command, [...bundled.references.get(command), ...personal.get(command)],
  ]));
  lastResult = { ...classify(frames, references, bundled.negatives), pitch };
  renderResult();
  status(lastResult.command === "unknown" ? "rejected" : "accepted");
}

async function record(target = "") {
  if (phase === "recording") {
    if (recording?.recorder.state === "recording") recording.recorder.stop();
    return;
  }
  if (phase !== "ready") return;
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    status("noMic", { target, error: true });
    return;
  }

  setPhase("loading", target);
  status("allowMic", { target });
  let stream;
  let context;
  let recorder;
  let timer;
  let animation;
  let capturing = false;

  function release() {
    capturing = false;
    clearTimeout(timer);
    cancelAnimationFrame(animation);
    stream?.getTracks().forEach((track) => track.stop());
    if (context?.state !== "closed") context?.close().catch(() => {});
    recording = null;
  }

  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true } });
    recorder = new MediaRecorder(stream);
    const chunks = [];
    recorder.addEventListener("dataavailable", (event) => {
      if (event.data.size) chunks.push(event.data);
    });
    recorder.addEventListener("error", () => {
      release();
      setPhase("ready");
      status("captureError", { target, error: true });
    }, { once: true });
    recorder.addEventListener("stop", async () => {
      if (!capturing) return;
      release();
      setPhase("analyzing", target);
      if (!target) clearResult();
      status("analyzing", { target });
      try {
        const input = new Blob(chunks, { type: recorder.mimeType });
        await analyze(await decode(await input.arrayBuffer()), target);
      } catch {
        status("captureError", { target, error: true });
      } finally {
        if (target) showSignal(lastSignal);
        setPhase("ready");
      }
    }, { once: true });
    recorder.start();
    capturing = true;
    recording = { recorder, release };
    setPhase("recording", target);
    status("recordingHint", { target });
    const started = performance.now();
    timer = setTimeout(() => {
      if (recorder.state === "recording") recorder.stop();
    }, 3000);
    if (audioContext) {
      context = new audioContext();
      context.resume().catch(() => {});
      const meter = context.createAnalyser();
      meter.fftSize = 1024;
      context.createMediaStreamSource(stream).connect(meter);
      const samples = new Float32Array(meter.fftSize);
      function tick() {
        meter.getFloatTimeDomainData(samples);
        draw(samples, true);
        $("duration").textContent = `${((performance.now() - started) / 1000).toFixed(2)} s`;
        animation = requestAnimationFrame(tick);
      }
      tick();
    }
  } catch (error) {
    release();
    setPhase("ready");
    const message = error.name === "NotAllowedError" ? "permission"
      : ["NotFoundError", "NotReadableError"].includes(error.name) ? "missingMic" : "captureError";
    status(message, { target, error: true });
  }
}

async function upload(file) {
  if (!file || phase !== "ready") return;
  if (file.size > 12 * 1024 * 1024) {
    status("largeFile", { error: true });
    return;
  }
  setPhase("analyzing");
  clearResult();
  status("analyzing");
  try {
    await analyze(await decode(await file.arrayBuffer()));
  } catch {
    status("decodeError", { error: true });
  } finally {
    setPhase("ready");
  }
}

async function playDemo() {
  if (phase !== "ready") return;
  setPhase("loading");
  clearResult();
  status("loading");
  let playback;
  try {
    if (audioContext) {
      try {
        demoContext ??= new audioContext();
        playback = demoContext.resume().then(() => true, () => false);
      } catch {
        // Analysis uses a separate offline context.
      }
    }
    const { demos } = await getSamples();
    const clip = demos.get($("demo").value);
    setPhase("analyzing");
    await analyze(clip);
    // Keep analysis available even if a browser policy delays or blocks playback.
    const canPlay = playback && await Promise.race([
      playback,
      new Promise((resolve) => setTimeout(() => resolve(false), 350)),
    ]);
    if (!canPlay) {
      status("playFailed");
      return;
    }
    const buffer = demoContext.createBuffer(1, clip.length, sampleRate);
    buffer.copyToChannel(clip, 0);
    const player = demoContext.createBufferSource();
    player.buffer = buffer;
    player.connect(demoContext.destination);
    setPhase("playing");
    await new Promise((resolve) => {
      player.addEventListener("ended", resolve, { once: true });
      player.start();
    });
  } catch {
    status(lastResult ? "playFailed" : "assetsError", { error: true });
  } finally {
    setPhase("ready");
  }
}

$("target").append(...commands.map((command) => new Option(command, command)));
$("language").addEventListener("click", () => {
  lang = lang === "fa" ? "en" : "fa";
  document.cookie = `academy_lang=${lang}; max-age=31536000; path=/; SameSite=Lax`;
  localize();
});
$("record").addEventListener("click", () => record());
$("train").addEventListener("click", () => record($("target").value));
$("upload").addEventListener("click", () => $("audio-file").click());
$("audio-file").addEventListener("change", (event) => {
  const file = event.target.files[0];
  event.target.value = "";
  upload(file);
});
$("run-demo").addEventListener("click", playDemo);
$("target").addEventListener("change", () => {
  status("", { target: $("target").value });
  syncControls();
});
$("reset").addEventListener("click", () => {
  personal.forEach((items) => { items.length = 0; });
  status("cleared", { target: $("target").value });
  syncControls();
});
window.addEventListener("pagehide", () => {
  if (!recording) return;
  recording.release();
  showSignal(lastSignal);
  status("", { target: pendingTarget });
  setPhase("ready");
});
localize();
draw();
