import * as ort from "onnxruntime-web/wasm";
import engine from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import { BIG, CACHE, createEar } from "./ear";
import type { Piece } from "./fill";

/** Reçu : adresse du modèle, puis « start » avec le numéro du chant, morceaux de son, « stop ». */
export type Ask = { load: string } | { start: number } | { sound: Float32Array } | { stop: true };
export type Answer =
  | { progress: number }
  | { ready: true }
  /** Texte nouvellement entendu ; `over` : tout a été traité. */
  | { turn: number; pieces: Piece[]; over: boolean }
  | { error: string };

const say = (a: Answer) => postMessage(a);
const RATE = 16000;
/** Modèle et moteur, en octets. */
const SIZE = 85.9e6;

/**
 * Fichier gardé sur l'appareil : il n'est téléchargé qu'une fois.
 * Le cache ordinaire du navigateur ne suffit pas, il se vide trop facilement.
 */
async function keep(url: string, onBytes: (n: number) => void) {
  const cache = await caches.open(CACHE);
  const kept = await cache.match(url);
  if (kept) return new Uint8Array(await kept.arrayBuffer());
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`Téléchargement impossible (${res.status}).`);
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

/** Oublie le moteur d'une ancienne version du site. */
async function tidy(current: string) {
  const cache = await caches.open(CACHE);
  for (const { url } of await cache.keys()) if (url.endsWith(".wasm") && url !== current) await cache.delete(url);
}

let ear: Awaited<ReturnType<typeof createEar>>;
let turn = 0;

async function load(base: string) {
  let bytes = 0;
  const get = (url: string) => keep(url, (n) => say({ progress: Math.min(1, (bytes += n) / SIZE) }));
  const wasm = new URL(engine, location.href).href;
  const [binary, decoder, joiner, tokens] = await Promise.all(
    [wasm, ...["decoder.onnx", "joiner.onnx", "tokens.txt"].map((f) => base + f)].map(get),
  );
  // Le gros fichier en dernier : s'il est gardé, les autres le sont aussi.
  const encoder = await get(base + BIG);
  await tidy(wasm);
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmBinary = binary;
  ear = await createEar(ort, { encoder, decoder, joiner, tokens: new TextDecoder().decode(tokens) });
  say({ ready: true });
}

// Un message à la fois, dans l'ordre d'arrivée.
let queue = Promise.resolve();
onmessage = ({ data }: MessageEvent<Ask>) => {
  queue = queue
    .then(async () => {
      if ("load" in data) await load(data.load);
      else if ("start" in data) {
        turn = data.start;
        await ear.reset();
      } else if ("sound" in data) say({ turn, pieces: await ear.hear(data.sound), over: false });
      // Un peu de silence pousse les derniers mots hors du modèle.
      else say({ turn, pieces: await ear.hear(new Float32Array(RATE * 1.5)), over: true });
    })
    .catch((e) => say({ error: String(e?.message ?? e) }));
};
