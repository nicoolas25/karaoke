import * as ort from "onnxruntime-web/wasm";
import { createEar } from "./oreille";

/** Reçu : adresse du modèle, puis « start », morceaux de son, « stop ». */
export type Ask = { load: string } | { start: true } | { sound: Float32Array } | { stop: true };
export type Answer =
  | { progress: number }
  | { ready: true; seconds: number }
  /** Texte nouvellement entendu, retard sur le micro et temps de calcul, en secondes. */
  | { text: string; late: number; busy: number; heard: number; over: boolean }
  | { error: string };

const say = (a: Answer) => postMessage(a);
const RATE = 16000;

/** Garde le modèle sur l'appareil : il n'est téléchargé qu'une fois. */
async function fetchModel(url: string, onBytes: (n: number) => void) {
  const cache = await caches.open("voix-kroko-fr-2025-08");
  const kept = await cache.match(url);
  if (kept) return new Uint8Array(await kept.arrayBuffer());
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`Téléchargement du modèle impossible (${res.status})`);
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const reader = res.body.getReader();
  for (let r = await reader.read(); !r.done; r = await reader.read()) {
    parts.push(r.value);
    onBytes(r.value.length);
  }
  const all = new Blob(parts);
  // Sans place pour le garder, on s'en sert quand même.
  await cache.put(url, new Response(all)).catch(() => {});
  return new Uint8Array(await all.arrayBuffer());
}

let ear: Awaited<ReturnType<typeof createEar>>;
let received = 0;
let treated = 0;
let busy = 0;

async function load(base: string) {
  const start = performance.now();
  ort.env.wasm.numThreads = 1;
  let bytes = 0;
  const get = (f: string) => fetchModel(base + f, (n) => say({ progress: (bytes += n) / 71e6 }));
  const [encoder, decoder, joiner, tokens] = await Promise.all(
    ["encoder.onnx", "decoder.onnx", "joiner.onnx", "tokens.txt"].map(get),
  );
  ear = await createEar(ort, { encoder, decoder, joiner, tokens: new TextDecoder().decode(tokens) });
  say({ ready: true, seconds: (performance.now() - start) / 1000 });
}

async function hear(sound: Float32Array, over: boolean) {
  const start = performance.now();
  const text = await ear.hear(sound);
  busy += (performance.now() - start) / 1000;
  treated += sound.length;
  say({ text, late: (received - treated) / RATE, busy, heard: treated / RATE, over });
}

// Un message à la fois, dans l'ordre d'arrivée.
let queue = Promise.resolve();
onmessage = ({ data }: MessageEvent<Ask>) => {
  if ("sound" in data) received += data.sound.length;
  queue = queue
    .then(async () => {
      if ("load" in data) await load(data.load);
      else if ("start" in data) {
        received = treated = busy = 0;
        await ear.reset();
      } else if ("sound" in data) await hear(data.sound, false);
      // Un peu de silence pousse les derniers mots hors du modèle.
      else await hear(new Float32Array(RATE * 1.5), true);
    })
    .catch((e) => say({ error: String(e?.message ?? e) }));
};
