import { addNoise, createAudioPlayer, decodeAudio, loadClip } from "./speech-audio.js";
import { cosine, operatingPoint, prepareClip } from "./speaker-features.js";

const lab = document.querySelector("#spk-sim-anchor");
const by = (id) => lab.querySelector(`#sv-${id}`);
const presets = {
  same: ["3752-4944-0042", "3752-4944-0057", true],
  different: ["777-126732-0078", "5536-43358-0004", false],
  chapter: ["5536-43359-0000", "5536-43358-0004", true],
};
const en = {
  idle: "Select a pair and compare its recordings.", processing: "Loading WeSpeaker and calculating both embeddings…",
  complete: "Comparison complete.", noFiles: "Select an audio file for each input.",
  short: "Use a clip of at least 1.5 seconds.", long: "Use a clip of up to 20 seconds.",
  quiet: "There is too little usable audio. Try a clear recording with speech and a short pause.",
  size: "Choose an audio file under 20 MB.", decode: "The file could not be decoded. Try WAV, MP3 or FLAC.",
  model: "The model could not run. Try a current browser with WebAssembly support.",
  evaluation: "The evaluation data could not be loaded.", playback: "Audio playback was unavailable.",
  same: "Same reader", different: "Different readers", noTruth: "Unknown", accept: "Accept match", reject: "Reject match",
};
const fa = {
  title: "آزمایشگاه تأیید گوینده",
  lead: "دو ضبط را با WeSpeaker ResNet34-LM مقایسه کنید و ببینید تغییر آستانه چگونه بر پذیرش و رد اشتباه اثر می‌گذارد.",
  compare: "مقایسهٔ دو ضبط", pair: "ضبط‌ها", samePreset: "یک گوینده · دو جمله", differentPreset: "دو گویندهٔ متفاوت",
  chapterPreset: "یک گوینده · دو فصل کتاب", uploadPreset: "دو فایل صوتی", fileA: "فایل A", fileB: "فایل B",
  noise: "افزودن نویز سفید به ضبط B پیش از پردازش", clean: "بدون نویز",
  filesNote: "برای هر فایل، گفتار یک گوینده با طول ۱٫۵ تا ۲۰ ثانیه انتخاب کنید. بار اول حدود ۳۷ مگابایت برای مدل و محیط اجرا دریافت می‌شود. پردازش روی همین دستگاه انجام می‌شود.",
  run: "مقایسهٔ ضبط‌ها", playNoisy: "شنیدن نمونهٔ B نویزی", score: "شباهت کسینوسی", decision: "تصمیم با آستانه",
  truth: "برچسب داده", thresholdLab: "آزمایش آستانهٔ تأیید", displaySplit: "توزیع امتیازها",
  test: "آزمون مستقل", development: "توسعه", threshold: "آستانهٔ پذیرش (امتیاز ≥)",
  sameLegend: "گویندهٔ یکسان", differentLegend: "گویندگان متفاوت", far: "نرخ پذیرش اشتباه", frr: "نرخ رد اشتباه",
  calibrationNote: "آستانهٔ پیش‌فرض با ضبط چهار گوینده تنظیم شده است. نتایج آزمون به چهار گویندهٔ دیگر مربوط است (۱۲ زوج هم‌گوینده و ۵۴ زوج ناهم‌گوینده). چند زوج ضبط‌های مشترک دارند و مستقل از هم نیستند. امتیازها شباهت کسینوسی‌اند و به صورت احتمال تفسیر نمی‌شوند.",
  method: "روش، محدودیت‌ها و منابع",
  methodText: "مدل دو بردار ۲۵۶بعدی را مقایسه می‌کند. ورودی مدل ۸۰ باند فیلتر لگاریتمی مل با حذف میانگین، فریم ۲۵ میلی‌ثانیه و گام ۱۰ میلی‌ثانیه است. ضبط‌های نمونه گفتار خوانده‌شدهٔ انگلیسی در شرایط تمیز هستند. برای ارزیابی فارسی، میکروفون دیگر یا محیط نویزی، از همان شرایط نمونه بگیرید و آستانه را با گویندگان جدا تنظیم کنید. این آزمایش برای اثبات هویت فرد کافی نیست.",
  provenance: "جزئیات داده و بازتولید", idle: "یک زوج انتخاب کنید و ضبط‌های آن را مقایسه کنید.",
  processing: "در حال بارگیری WeSpeaker و محاسبهٔ دو بردار…", complete: "مقایسه انجام شد.",
  noFiles: "برای هر دو ورودی یک فایل صوتی انتخاب کنید.", short: "یک قطعهٔ حداقل ۱٫۵ ثانیه‌ای انتخاب کنید.",
  long: "یک قطعهٔ حداکثر ۲۰ ثانیه‌ای انتخاب کنید.", quiet: "صوت قابل استفاده کم است. گفتار واضحی با مکث کوتاه امتحان کنید.",
  size: "فایلی کوچک‌تر از ۲۰ مگابایت انتخاب کنید.", decode: "فایل خوانده نشد. WAV، MP3 یا FLAC امتحان کنید.",
  model: "اجرای مدل ممکن نشد. از مرورگری به‌روز با پشتیبانی WebAssembly استفاده کنید.",
  evaluation: "داده‌های ارزیابی بارگیری نشدند.", playback: "پخش صوت ممکن نشد.",
  same: "گویندهٔ یکسان", different: "گویندگان متفاوت", noTruth: "نامشخص", accept: "پذیرش تطابق", reject: "رد تطابق",
};
const translatedTitles = { ar: "مختبر التحقق من المتحدث", zh: "说话人验证实验室" };
const staticCopy = [...lab.querySelectorAll("[data-sv]")].map((element) => [element, element.textContent.trim()]);
const pending = new Map();
const audioPlayer = createAudioPlayer();
let noisePlayRequest = 0;
const savedEmbeddings = new Map();
let modelWorker;
let request = 0;
let score;
let scoreState = "idle";
let evaluation;
let evaluationFailed = false;
let busy = false;
let thresholdChanged = false;

const persian = () => document.documentElement.lang === "fa";
const t = (key) => (persian() ? fa[key] : undefined) ?? en[key] ?? key;

function setStatus(key) {
  scoreState = key;
  by("status").textContent = t(key);
}

function speakSource(id) {
  return new URL(`../speech/${id}.flac`, import.meta.url).href;
}

function updatePair() {
  const pair = presets[by("pair").value];
  by("samples").hidden = !pair;
  by("files").hidden = Boolean(pair);
  by("noise-field").hidden = !pair;
  for (const [index, slot] of ["a", "b"].entries()) {
    const player = by(slot);
    player.pause();
    if (pair) {
      player.src = speakSource(pair[index]);
      by("label-" + slot).textContent = `${slot.toUpperCase()} · ${pair[index]}`;
    } else {
      player.removeAttribute("src");
      player.load();
    }
  }
  clearScore();
}

function clearScore() {
  noisePlayRequest++;
  audioPlayer.stop();
  score = undefined;
  by("play-noisy").hidden = by("pair").value === "files" || by("noise").value === "clean";
  setStatus("idle");
  renderDecision();
}

function renderDecision() {
  const preset = presets[by("pair").value];
  const threshold = Number(by("threshold").value);
  by("threshold-value").textContent = threshold.toFixed(2);
  by("score").textContent = score?.toFixed(3) ?? "—";
  by("decision").textContent = score === undefined ? "—" : t(score >= threshold ? "accept" : "reject");
  by("decision").dataset.outcome = score === undefined ? "" : score >= threshold ? "accept" : "reject";
  by("truth").textContent = t(preset ? preset[2] ? "same" : "different" : "noTruth");
}

function makeModelWorker() {
  if (modelWorker) return modelWorker;
  const worker = new Worker(new URL("./speaker-model.worker.js", import.meta.url), { type: "module" });
  worker.addEventListener("message", ({ data }) => {
    const action = pending.get(data.id);
    if (!action) return;
    pending.delete(data.id);
    if (data.error) action.reject(new Error("model"));
    else action.resolve(data.embedding);
  });
  worker.addEventListener("error", () => {
    worker.terminate();
    modelWorker = undefined;
    for (const action of pending.values()) action.reject(new Error("model"));
    pending.clear();
  });
  modelWorker = worker;
  return worker;
}

function computeEmbedding(signal) {
  return new Promise((resolve, reject) => {
    const id = ++request;
    try {
      const worker = makeModelWorker();
      pending.set(id, { resolve, reject });
      worker.postMessage({ id, signal }, [signal.buffer]);
    } catch {
      pending.delete(id);
      reject(new Error("model"));
    }
  });
}

async function fromPreset(id, noise = "clean") {
  const key = `${id}:${noise}`;
  if (!savedEmbeddings.has(key)) {
    const computation = loadClip(id).then((signal) =>
      computeEmbedding(noise === "clean" ? signal : addNoise(signal, Number(noise))));
    savedEmbeddings.set(key, computation);
    computation.catch(() => savedEmbeddings.delete(key));
  }
  return savedEmbeddings.get(key);
}

async function fromFile(file) {
  if (file.size > 20 * 1024 * 1024) throw new Error("size");
  let signal;
  try {
    signal = await decodeAudio(await file.arrayBuffer());
  } catch {
    throw new Error("decode");
  }
  return prepareClip(signal);
}

async function run() {
  if (busy) return;

  const preset = presets[by("pair").value];
  const a = by("file-a").files[0];
  const b = by("file-b").files[0];
  if (!preset && (!a || !b)) {
    setStatus("noFiles");
    return;
  }

  busy = true;
  const locked = ["pair", "run", "noise", "file-a", "file-b", "play-noisy"];
  locked.forEach((id) => { by(id).disabled = true; });
  setStatus("processing");
  try {
    const embeddings = preset
      ? await Promise.all([fromPreset(preset[0]), fromPreset(preset[1], by("noise").value)])
      : await Promise.all((await Promise.all([fromFile(a), fromFile(b)])).map(computeEmbedding));
    score = cosine(...embeddings);
    renderDecision();
    setStatus("complete");
  } catch (error) {
    score = undefined;
    renderDecision();
    setStatus(en[error.message] ? error.message : "model");
  } finally {
    busy = false;
    locked.forEach((id) => { by(id).disabled = false; });
  }
}

function drawScores() {
  const canvas = by("chart");
  const ctx = canvas.getContext("2d");
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);
  if (!evaluation) return;
  const { target, nonTarget } = evaluation.scores[by("split").value];
  const threshold = Number(by("threshold").value);
  const trials = [
    ...target.map((value) => ({ same: true, score: value })),
    ...nonTarget.map((value) => ({ same: false, score: value })),
  ];
  const stats = operatingPoint(trials, threshold);
  const format = (count, total) => `${(count / total * 100).toFixed(1)}% · ${count}/${total}`;
  by("far").textContent = format(stats.falseAlarms, stats.impostors);
  by("frr").textContent = format(stats.misses, stats.targets);

  const bins = 32;
  const groups = [nonTarget, target].map((values) => {
    const result = Array(bins).fill(0);
    for (const value of values) result[Math.min(bins - 1, Math.floor((value + 1) / 2 * bins))]++;
    return result;
  });
  const max = Math.max(...groups.flat());
  const pad = 32;
  const span = (width - 2 * pad) / bins;
  const bottom = height - 31;
  ctx.strokeStyle = "#52677e";
  ctx.beginPath();
  ctx.moveTo(pad, bottom);
  ctx.lineTo(width - pad, bottom);
  ctx.stroke();
  [groups[0], groups[1]].forEach((counts, index) => {
    ctx.fillStyle = ["#fcbd81", "#75dfda"][index];
    counts.forEach((count, bin) => {
      const bar = count / max * (bottom - 16);
      ctx.fillRect(pad + (bin + index * .42) * span, bottom - bar, span * .4, bar);
    });
  });
  const line = pad + (threshold + 1) / 2 * (width - 2 * pad);
  ctx.strokeStyle = "#f4f7fb";
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(line, 10);
  ctx.lineTo(line, bottom);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = "16px system-ui";
  ctx.fillStyle = "#c8d8e6";
  ctx.textAlign = "center";
  [-1, -.5, 0, .5, 1].forEach((label) => ctx.fillText(label, pad + (label + 1) / 2 * (width - 2 * pad), height - 9));
}

function localize() {
  const lang = document.documentElement.lang.slice(0, 2);
  for (const [element, text] of staticCopy) {
    const key = element.dataset.sv;
    element.textContent = persian() ? fa[key] ?? text : key === "title" ? translatedTitles[lang] ?? text : text;
    element.lang = persian() || (key === "title" && translatedTitles[lang]) ? document.documentElement.lang : "en";
  }
  setStatus(scoreState);
  by("eval-status").textContent = evaluationFailed ? t("evaluation") : "";
  renderDecision();
}

by("pair").addEventListener("change", updatePair);
for (const id of ["noise", "file-a", "file-b"]) by(id).addEventListener("change", clearScore);
by("run").addEventListener("click", run);
by("play-noisy").addEventListener("click", async () => {
  const button = by("play-noisy");
  const preset = presets[by("pair").value];
  if (!preset || button.disabled) return;
  button.disabled = true;
  const noise = Number(by("noise").value);
  const request = ++noisePlayRequest;
  try {
    const signal = await loadClip(preset[1]);
    if (request === noisePlayRequest) await audioPlayer.play(addNoise(signal, noise));
  } catch {
    if (request === noisePlayRequest) setStatus("playback");
  } finally {
    button.disabled = busy;
  }
});
by("threshold").addEventListener("input", () => {
  thresholdChanged = true;
  renderDecision();
  drawScores();
});
by("split").addEventListener("change", drawScores);
new MutationObserver(localize).observe(document.documentElement, { attributeFilter: ["lang"] });
localize();
updatePair();

fetch(new URL("../speech/verification/evaluation.json", import.meta.url))
  .then((response) => {
    if (!response.ok) throw new Error("Evaluation unavailable");
    return response.json();
  })
  .then((data) => {
    evaluation = data;
    if (!thresholdChanged) {
      by("threshold").value = evaluation.threshold;
      renderDecision();
    }
    drawScores();
  })
  .catch(() => {
    evaluationFailed = true;
    localize();
  });
