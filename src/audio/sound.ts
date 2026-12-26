/** The sounds the game asks for. Tests use the silent version. */
export interface GameSound {
  ding(): void;
  doors(): void;
  tick(): void;
  pickup(): void;
  hit(): void;
  mistake(): void;
}

export const SILENT: GameSound = {
  ding() {},
  doors() {},
  tick() {},
  pickup() {},
  hit() {},
  mistake() {},
};

/** Every sound is made in code. Nothing is loaded. */
export class Sound implements GameSound {
  private context: AudioContext | null = null;

  /** Browsers only allow sound after a click, so this is called when play starts. */
  setRunning(running: boolean): void {
    if (running) {
      this.context ??= new AudioContext();
      void this.context.resume();
    } else {
      void this.context?.suspend();
    }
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
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + seconds);
  }
}
