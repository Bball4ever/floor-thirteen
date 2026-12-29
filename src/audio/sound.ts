import { CONFIG } from "../config";

/** A quiet loop that belongs to one floor. */
export interface Air {
  /** Seconds. */
  readonly beat: number;
  /** How long the loop is. */
  readonly beats: number;
  readonly voice: keyof typeof VOICES;
  /** Each note: the beat, how many half steps above A3, and its length in beats. */
  readonly notes: readonly (readonly [beat: number, note: number, beats: number])[];
}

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
  /** One footstep. */
  step(fast: boolean): void;
  /** Feet meeting the ground after a jump or a fall. */
  land(): void;
  /** Elevator music and the hum of the building, as loudness. */
  ambience(music: number, hum: number): void;
  /** What the floor out there sounds like, or null for only the hum. It plays whenever the hum does. */
  air(air: Air | null): void;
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
  step() {},
  land() {},
  ambience() {},
  air() {},
  scrape() {},
};

/** How loud a floor's own tune is. It makes way for whatever is closing in. */
export const airLoudness = (hum: number, warning: number): number =>
  hum > 0 ? CONFIG.audio.air * Math.max(0, 1 - warning / CONFIG.audio.airGoneBy) : 0;

/** Every sound is made in code. Nothing is loaded. */
export class Sound implements GameSound {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private volume = 1;
  private noise: AudioBuffer | null = null;
  private room: { music: GainNode; hum: GainNode } | null = null;
  /** The floor's own loop: what it should be, and what is playing. */
  private wanted: Air | null = null;
  /** How loud the warning is right now. */
  private closingIn = 0;
  private tune: { of: Air; source: AudioBufferSourceNode; gain: GainNode } | null = null;
  private left = false;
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
    this.closingIn = level;
    if (!this.context || (!this.drag && level === 0)) return;
    this.drag ??= this.makeDrag(this.context);
    this.drag.gain.gain.setTargetAtTime(level * level * 0.5, this.context.currentTime, 0.05);
    this.drag.pan.pan.setTargetAtTime(pan, this.context.currentTime, 0.05);
  }

  step(fast: boolean): void {
    this.left = !this.left;
    this.puff(fast ? 0.07 : 0.09, CONFIG.audio.footstep * (fast ? 1.5 : 1), this.left ? 420 : 500);
  }

  land(): void {
    this.puff(0.14, CONFIG.audio.landing, 260);
  }

  ambience(music: number, hum: number): void {
    const { context } = this;
    if (!context) return;
    this.room ??= this.makeRoom(context);
    this.room.music.gain.setTargetAtTime(music, context.currentTime, CONFIG.audio.fadeSeconds);
    this.room.hum.gain.setTargetAtTime(hum, context.currentTime, CONFIG.audio.fadeSeconds);
    if (this.tune?.of !== this.wanted) this.startTune(context);
    this.tune?.gain.gain.setTargetAtTime(airLoudness(hum, this.closingIn), context.currentTime, CONFIG.audio.fadeSeconds);
  }

  air(air: Air | null): void {
    this.wanted = air;
  }

  private startTune(context: AudioContext): void {
    if (this.tune) {
      const { source, gain } = this.tune;
      const { airStop } = CONFIG.audio;
      gain.gain.cancelScheduledValues(context.currentTime);
      gain.gain.setTargetAtTime(0, context.currentTime, airStop / 5);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
      };
      source.stop(context.currentTime + airStop);
    }
    this.tune = null;
    if (!this.wanted) return;
    const source = context.createBufferSource();
    source.buffer = render(context, this.wanted);
    source.loop = true;
    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(gain).connect(this.master!);
    source.start();
    this.tune = { of: this.wanted, source, gain };
  }

  /** A short soft burst of noise. */
  private puff(seconds: number, volume: number, hz: number): void {
    const { context } = this;
    if (!context) return;
    this.noise ??= hiss(context);
    const source = context.createBufferSource();
    source.buffer = this.noise;
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = hz;
    const gain = context.createGain();
    const now = context.currentTime;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    source.connect(filter).connect(gain).connect(this.master!);
    source.start(now, 0, seconds);
  }

  /** The music and the hum, made once and turned up or down as needed. */
  private makeRoom(context: AudioContext): { music: GainNode; hum: GainNode } {
    this.noise ??= hiss(context);
    const loop = (buffer: AudioBuffer, lowpass: number): GainNode => {
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = lowpass;
      const gain = context.createGain();
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(this.master!);
      source.start();
      return gain;
    };
    return { music: loop(render(context, ELEVATOR), 1800), hum: loop(this.noise, 150) };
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

function hiss(context: AudioContext): AudioBuffer {
  const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const data = buffer.getChannelData(0);
  // Only a sound, so it doesn't come from the run's seed.
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/** What a note sounds like: how fast it comes in, how fast it fades, and what is in it besides the note itself. */
const VOICES = {
  /** The elevator's. */
  organ: { swell: 200, fade: 4, over: [[1, 1], [2, 0.25]] },
  box: { swell: 40, fade: 7, over: [[1, 1], [4, 0.3], [6.2, 0.08]] },
  tick: { swell: 10, fade: 26, over: [[1, 1], [3.1, 0.4]] },
  drop: { swell: 60, fade: 16, over: [[1, 1], [1.5, 0.3]] },
  pad: { swell: 9000, fade: 2.5, over: [[1, 1], [2, 0.3], [3, 0.1]] },
  buzz: { swell: 14000, fade: 1.5, over: [[1, 1], [2, 0.5], [3, 0.35], [5, 0.15]] },
} as const satisfies Record<string, { swell: number; fade: number; over: readonly (readonly [times: number, loud: number])[] }>;

/** Four slow bars of something pleasant, over and over. */
const ELEVATOR: Air = {
  beat: 0.62, beats: 16, voice: "organ",
  notes: [
    [0, 3, 3], [0, 7, 3], [0, 10, 3], [0.5, 19, 0.5], [1, 15, 1], [2, 14, 0.5], [2.5, 12, 1.5],
    [4, 0, 3], [4, 7, 3], [4, 8, 3], [4.5, 12, 0.5], [5, 15, 1], [6, 12, 1.5],
    [8, 5, 3], [8, 8, 3], [8, 12, 3], [8.5, 17, 0.5], [9, 15, 1], [10, 12, 0.5], [10.5, 10, 1.5],
    [12, -2, 3], [12, 5, 3], [12, 8, 3], [12.5, 14, 0.5], [13, 10, 1], [14, 14, 2],
  ],
};

function render(context: AudioContext, { beat: seconds, beats: long, voice, notes }: Air): AudioBuffer {
  const rate = 22050;
  const buffer = context.createBuffer(1, Math.round(long * seconds * rate), rate);
  const data = buffer.getChannelData(0);
  const { swell: rise, fade, over } = VOICES[voice];
  for (const [beat, note, beats] of notes) {
    const turn = (2 * Math.PI * 220 * 2 ** (note / 12)) / rate;
    const start = Math.round(beat * seconds * rate);
    // Notes ring a little past their length, and past the end of the loop into its start.
    const length = Math.round((beats * seconds + 0.5) * rate);
    for (const [times, loud] of over) {
      for (let i = 0; i < length; i++) {
        const swell = Math.min(1, i / rise) * Math.exp((-fade * i) / length) * (1 - i / length);
        const at = (start + i) % data.length;
        data[at] = data[at]! + 0.16 * loud * swell * Math.sin(times * turn * i);
      }
    }
  }
  return buffer;
}
