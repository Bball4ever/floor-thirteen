/** The sounds the game asks for. Tests use the silent version. */
export interface GameSound {
  ding(): void;
  doors(): void;
  tick(): void;
  pickup(): void;
  hit(): void;
  mistake(): void;
  /** A dragging sound that follows whatever is closing in. Level 0 is silent. */
  scrape(level: number, pan: number): void;
}

export const SILENT: GameSound = {
  ding() {},
  doors() {},
  tick() {},
  pickup() {},
  hit() {},
  mistake() {},
  scrape() {},
};

/** Every sound is made in code. Nothing is loaded. */
export class Sound implements GameSound {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private volume = 1;
  private drag: { gain: GainNode; pan: StereoPannerNode } | null = null;

  /** Browsers only allow sound after a click, so this is called when play starts. */
  setRunning(running: boolean): void {
    if (running) {
      if (!this.context) {
        this.context = new AudioContext();
        this.master = this.context.createGain();
        this.master.gain.value = this.volume;
        this.master.connect(this.context.destination);
      }
      void this.context.resume();
    } else {
      void this.context?.suspend();
    }
  }

  setVolume(volume: number): void {
    this.volume = volume;
    if (this.master) this.master.gain.value = volume;
  }

  ding(): void {
    this.tone(1175, 0.9, 0.16);
    this.tone(880, 1.2, 0.12, 0.18);
  }

  doors(): void {
    this.tone(70, 0.8, 0.18, 0, "triangle", 48);
  }

  tick(): void {
    this.tone(1900, 0.04, 0.1, 0, "square");
  }

  pickup(): void {
    this.tone(660, 0.12, 0.12);
    this.tone(990, 0.25, 0.12, 0.09);
  }

  hit(): void {
    this.tone(150, 0.45, 0.35, 0, "sawtooth", 45);
  }

  mistake(): void {
    this.tone(220, 0.25, 0.15, 0, "square", 160);
  }

  scrape(level: number, pan: number): void {
    if (!this.context || (!this.drag && level === 0)) return;
    this.drag ??= this.makeDrag(this.context);
    this.drag.gain.gain.setTargetAtTime(level * level * 0.5, this.context.currentTime, 0.05);
    this.drag.pan.pan.setTargetAtTime(pan, this.context.currentTime, 0.05);
  }

  /** One looping scrape, made once and turned up or down as needed. */
  private makeDrag(context: AudioContext): { gain: GainNode; pan: StereoPannerNode } {
    const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = buffer.getChannelData(0);
    // Noise that swells about seven times a second sounds like something heavy being dragged.
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * (0.55 + 0.45 * Math.sin((i / data.length) * Math.PI * 14));
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 420;
    const gain = context.createGain();
    gain.gain.value = 0;
    const pan = context.createStereoPanner();
    source.connect(filter).connect(gain).connect(pan).connect(this.master!);
    source.start();
    return { gain, pan };
  }

  private tone(hz: number, seconds: number, volume: number, delay = 0, type: OscillatorType = "sine", endHz = hz): void {
    const context = this.context;
    if (!context) return;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(hz, start);
    oscillator.frequency.exponentialRampToValueAtTime(endHz, start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    oscillator.connect(gain).connect(this.master!);
    oscillator.start(start);
    oscillator.stop(start + seconds);
  }
}
