// Read-aloud using the browser's built-in speech synthesis.
// Text is spoken on the device; nothing is uploaded or stored here.
//
// Long text is split into short chunks because some browsers cut off a
// single long utterance. Pause is done by cancelling and remembering the
// chunk, since native pause/resume is unreliable on Android.

const MAX_CHUNK = 220;

export function splitIntoChunks(text) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const sentences = clean.match(/[^.!?…]+[.!?…]+["'”’)\]]*|[^.!?…]+$/g) || [clean];
  const chunks = [];
  for (let sentence of sentences) {
    sentence = sentence.trim();
    while (sentence.length > MAX_CHUNK) {
      let cut = sentence.lastIndexOf(', ', MAX_CHUNK);
      if (cut < 60) cut = sentence.lastIndexOf(' ', MAX_CHUNK);
      if (cut < 1) cut = MAX_CHUNK;
      chunks.push(sentence.slice(0, cut + 1).trim());
      sentence = sentence.slice(cut + 1).trim();
    }
    if (sentence) chunks.push(sentence);
  }
  return chunks;
}

export class Speaker {
  constructor(onChange = () => {}) {
    this.synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
    this.supported = Boolean(this.synth && window.SpeechSynthesisUtterance);
    this.onChange = onChange;
    this.chunks = [];
    this.index = 0;
    this.label = '';
    this.status = 'idle'; // idle | playing | paused
    this.rate = 1;
    this.voiceName = '';
    this.run = 0; // increases whenever playback is restarted or stopped
  }

  voices() {
    return this.supported ? this.synth.getVoices() : [];
  }

  state() {
    return {
      status: this.status,
      label: this.label,
      index: this.index,
      total: this.chunks.length,
      error: this.error || '',
    };
  }

  emit() {
    this.onChange(this.state());
  }

  speak(text, label = '') {
    if (!this.supported) return;
    this.chunks = splitIntoChunks(text);
    this.index = 0;
    this.label = label;
    this.error = '';
    if (!this.chunks.length) return this.stop();
    this.status = 'playing';
    this.playCurrent();
  }

  playCurrent() {
    const run = ++this.run;
    this.synth.cancel();
    const utterance = new SpeechSynthesisUtterance(this.chunks[this.index]);
    utterance.rate = this.rate;
    const voice = this.voices().find((v) => v.name === this.voiceName);
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    }
    utterance.onend = () => {
      if (run !== this.run) return; // superseded by pause, stop or a new text
      this.index += 1;
      if (this.index >= this.chunks.length) return this.stop();
      this.playCurrent();
    };
    utterance.onerror = (event) => {
      if (run !== this.run) return;
      if (event.error === 'interrupted' || event.error === 'canceled') return;
      this.stop('This browser could not read the text aloud.');
    };
    this.current = utterance; // keep a reference so it is not garbage-collected
    this.synth.speak(utterance);
    this.emit();
  }

  pause() {
    if (this.status !== 'playing') return;
    this.run += 1;
    this.synth.cancel();
    this.status = 'paused';
    this.emit();
  }

  resume() {
    if (this.status !== 'paused') return;
    this.status = 'playing';
    this.playCurrent();
  }

  stop(error = '') {
    this.run += 1;
    if (this.supported) this.synth.cancel();
    this.chunks = [];
    this.index = 0;
    this.status = 'idle';
    this.error = error;
    this.emit();
  }
}
