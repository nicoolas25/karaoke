// Envoie le son du micro par morceaux d'un dixième de seconde (16 000 mesures par seconde).
registerProcessor(
  "micro",
  class extends AudioWorkletProcessor {
    piece = new Float32Array(1600);
    size = 0;
    process([[sound]]) {
      for (const v of sound ?? []) {
        this.piece[this.size++] = v;
        if (this.size === this.piece.length) {
          this.port.postMessage(this.piece);
          this.size = 0;
        }
      }
      return true;
    }
  },
);
