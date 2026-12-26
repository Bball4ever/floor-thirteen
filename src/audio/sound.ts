/** The sounds the game asks for. Tests use the silent version. */
export interface GameSound {
  ding(): void;
  doors(): void;
  tick(): void;
  pickup(): void;
  hit(): void;
  mistake(): void;
  /** Something is about to happen to the whole floor. */
  warning(): void;
  /** Cuts off anything still queued, so nothing carries over from the last floor. */
  silence(): void;
  /** Gravity turned over. */
  flip(): void;
  /** A heavy piece sliding into place. */
  slide(): void;
  /** Harmless office noises. */
  phone(): void;
  knock(): void;
  creak(): void;
  /** Something falls over. */
  thud(): void;
  /** An angry whisper. */
  hush(): void;
  /** A tile about to go. */
  crack(): void;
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
  warning() {},
  silence() {},
  flip() {},
  slide() {},
  phone() {},
  knock() {},
  creak() {},
  thud() {},
  hush() {},
  crack() {},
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

  /** Tones that are sounding or still queued. */
  private readonly playing = new Set<OscillatorNode>();

  setVolume(volume: number): void {
    this.volume = volume;
    if (this.master) this.master.gain.value = volume;
  }

  silence(): void {
    for (const oscillator of this.playing) oscillator.stop();
    this.playing.clear();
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

  warning(): void {
    for (let i = 0; i < 4; i++) this.tone(i % 2 ? 520 : 780, 0.22, 0.16, i * 0.5, "triangle");
  }

  flip(): void {
    this.tone(90, 0.7, 0.25, 0, "sine", 260);
  }

  slide(): void {
    this.tone(130, 0.3, 0.16, 0, "triangle", 85);
    this.tone(210, 0.07, 0.2, 0.3, "square", 120);
  }

  phone(): void {
    for (const at of [0, 0.35]) for (let i = 0; i < 6; i++) this.tone(i % 2 ? 1320 : 1050, 0.05, 0.05, at + i * 0.045, "square");
  }

  knock(): void {
    for (const at of [0, 0.22, 0.44]) this.tone(170, 0.09, 0.25, at, "triangle", 70);
  }

  creak(): void {
    this.tone(240, 0.8, 0.05, 0, "sawtooth", 330);
  }

  thud(): void {
    this.tone(120, 0.18, 0.3, 0, "triangle", 45);
    this.tone(260, 0.06, 0.1, 0.05, "square", 90);
  }

  hush(): void {
    this.tone(2600, 0.5, 0.06, 0, "sawtooth", 1800);
    this.tone(2900, 0.5, 0.05, 0.03, "sawtooth", 2100);
  }

  crack(): void {
    this.tone(420, 0.05, 0.12, 0, "square", 180);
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
    this.playing.add(oscillator);
    oscillator.onended = () => this.playing.delete(oscillator);
  }
}
