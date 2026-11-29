// Capture du micro, par blocs d'environ 100 ms.
class Capteur extends AudioWorkletProcessor {
  constructor() {
    super();
    this.bloc = new Float32Array(Math.round(sampleRate / 10));
    this.rempli = 0;
  }

  process([entree]) {
    const voie = entree[0];
    if (voie) {
      for (const v of voie) {
        this.bloc[this.rempli++] = v;
        if (this.rempli === this.bloc.length) {
          this.port.postMessage(this.bloc.slice());
          this.rempli = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('capteur', Capteur);
