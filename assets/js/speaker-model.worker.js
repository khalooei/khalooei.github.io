import * as ort from "../speech/verification/ort.wasm.min.mjs";
import { logMel } from "./speaker-features.js";

ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = new URL("../speech/verification/", import.meta.url).href;
let sessionPromise;

function model() {
  sessionPromise ??= ort.InferenceSession.create(
    new URL("../speech/verification/wespeaker-resnet34-lm.onnx", import.meta.url).href,
    { executionProviders: ["wasm"] },
  ).catch((error) => {
    sessionPromise = undefined;
    throw error;
  });
  return sessionPromise;
}

self.addEventListener("message", async ({ data: { id, signal } }) => {
  try {
    const session = await model();
    const features = logMel(signal);
    const outputs = await session.run({
      [session.inputNames[0]]: new ort.Tensor("float32", features.data, features.dimensions),
    });
    const output = outputs[session.outputNames.at(-1)];
    const embedding = Float32Array.from(output.data);
    output.dispose();
    self.postMessage({ id, embedding }, [embedding.buffer]);
  } catch (error) {
    self.postMessage({ id, error: error.message });
  }
});
