/**
 * Tech > Speech Intelligence > Live Test: hands the sound of the microphone to the
 * page a tenth of a second at a time. Runs on the audio thread, so it only copies.
 */
class LiveMicrophone extends AudioWorkletProcessor {
  constructor() {
    super();
    this.block = new Float32Array(Math.round(sampleRate / 10));
    this.filled = 0;
  }

  process(inputs) {
    const samples = inputs[0]?.[0];
    if (!samples) return true;
    for (const sample of samples) {
      this.block[this.filled] = sample;
      this.filled += 1;
      if (this.filled === this.block.length) {
        this.port.postMessage(this.block.slice());
        this.filled = 0;
      }
    }
    return true;
  }
}

registerProcessor('live-microphone', LiveMicrophone);
