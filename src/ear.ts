import type { InferenceSession, Tensor } from "onnxruntime-web/wasm";
import { BANDS, framer } from "./fbank";
import type { Piece } from "./fill";

type Ort = typeof import("onnxruntime-web/wasm");
export type Files = { encoder: Uint8Array; decoder: Uint8Array; joiner: Uint8Array; tokens: string };

/** Fichiers gardés sur l'appareil. Changer ce nom les ferait tous retélécharger. */
export const CACHE = "voix-kroko-fr-2025-08";
export const BIG = "encoder.onnx";

/** Images lues à chaque passage, et avance d'un passage au suivant (1,28 s). */
const WINDOW = 141;
const STEP = 128;

/** Reconnaissance au fil de l'eau (modèle Zipformer « transducer », lecture gloutonne). */
export async function createEar(ort: Ort, files: Files) {
  const [encoder, decoder, joiner] = await Promise.all(
    [files.encoder, files.decoder, files.joiner].map((f) => ort.InferenceSession.create(f)),
  );
  const names = files.tokens.split("\n").map((l) => l.slice(0, l.lastIndexOf(" ")));

  const empty = () => {
    const states: Record<string, Tensor> = {};
    for (const input of encoder.inputMetadata as InferenceSession.TensorValueMetadata[]) {
      if (input.name === "x") continue;
      const shape = input.shape.map((d) => (typeof d === "number" ? d : 1));
      const size = shape.reduce((a, b) => a * b, 1);
      states[input.name] =
        input.type === "int64"
          ? new ort.Tensor("int64", new BigInt64Array(size), shape)
          : new ort.Tensor("float32", new Float32Array(size), shape);
    }
    return states;
  };
  const predict = async (last: number[]) => {
    const y = new ort.Tensor("int64", BigInt64Array.from(last, BigInt), [1, 2]);
    return (await decoder.run({ y })).decoder_out;
  };

  let states = empty();
  let context = [-1, 0];
  let guess = await predict(context);
  let toFrames = framer();
  let frames: Float32Array[] = [];
  /** Images déjà traitées. */
  let done = 0;

  return {
    async reset() {
      states = empty();
      context = [-1, 0];
      guess = await predict(context);
      toFrames = framer();
      frames = [];
      done = 0;
    },
    /** Écoute un morceau de son et rend le texte nouvellement entendu, avec ses instants. */
    async hear(sound: Float32Array): Promise<Piece[]> {
      frames.push(...toFrames(sound));
      const pieces: Piece[] = [];
      while (frames.length >= WINDOW) {
        const x = new Float32Array(WINDOW * BANDS);
        for (let i = 0; i < WINDOW; i++) x.set(frames[i], i * BANDS);
        frames = frames.slice(STEP);
        const out = await encoder.run({ x: new ort.Tensor("float32", x, [1, WINDOW, BANDS]), ...states });
        for (const name of Object.keys(states)) states[name] = out[`new_${name}`];
        const [, count, dim] = out.encoder_out.dims;
        const data = out.encoder_out.data as Float32Array;
        for (let t = 0; t < count; t++) {
          const encoder_out = new ort.Tensor("float32", data.slice(t * dim, (t + 1) * dim), [1, dim]);
          const logit = (await joiner.run({ encoder_out, decoder_out: guess })).logit.data as Float32Array;
          const best = logit.indexOf(logit.reduce((a, b) => Math.max(a, b)));
          if (!best || names[best].startsWith("<")) continue;
          pieces.push({ text: names[best].replace("▁", " "), t: (done + (t * STEP) / count) / 100 });
          context = [context[1], best];
          guess = await predict(context);
        }
        done += STEP;
      }
      return pieces;
    },
  };
}
