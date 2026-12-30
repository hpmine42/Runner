export type SoundName = 'start' | 'jump' | 'roll' | 'coin' | 'power' | 'crash';

const STORAGE_KEY = 'subway-runner-muted';

/** Tiny procedural sound effects; no audio files or network requests required. */
export class SoundFX {
  private context: AudioContext | null = null;
  private muted = false;

  constructor() {
    try {
      this.muted = localStorage.getItem(STORAGE_KEY) === 'true';
    } catch {
      this.muted = false;
    }
  }

  get isMuted(): boolean {
    return this.muted;
  }

  toggle(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem(STORAGE_KEY, String(this.muted));
    } catch {
      // The setting still applies for this session when storage is blocked.
    }
    return !this.muted;
  }

  unlock(): void {
    if (this.muted) {
      return;
    }
    if (!this.context) {
      const audioWindow = window as typeof window & {
        webkitAudioContext?: typeof AudioContext;
      };
      const AudioContextConstructor = window.AudioContext ?? audioWindow.webkitAudioContext;
      if (!AudioContextConstructor) {
        return;
      }
      try {
        this.context = new AudioContextConstructor();
      } catch {
        this.context = null;
        return;
      }
    }
    if (this.context.state === 'suspended') {
      void this.context.resume().catch(() => undefined);
    }
  }

  play(name: SoundName): void {
    if (this.muted || !this.context) {
      return;
    }
    const context = this.context;
    if (context.state === 'suspended') {
      void context.resume().then(() => this.tone(name)).catch(() => undefined);
      return;
    }
    this.tone(name);
  }

  dispose(): void {
    if (this.context) {
      void this.context.close().catch(() => undefined);
      this.context = null;
    }
  }

  private tone(name: SoundName): void {
    const context = this.context;
    if (!context || this.muted) {
      return;
    }
    const now = context.currentTime;
    const settings: Record<SoundName, { frequency: number; end: number; duration: number; volume: number; type: OscillatorType }> = {
      start: { frequency: 330, end: 660, duration: 0.16, volume: 0.035, type: 'sine' },
      jump: { frequency: 420, end: 760, duration: 0.13, volume: 0.03, type: 'sine' },
      roll: { frequency: 190, end: 95, duration: 0.16, volume: 0.025, type: 'triangle' },
      coin: { frequency: 760, end: 1120, duration: 0.11, volume: 0.025, type: 'sine' },
      power: { frequency: 300, end: 900, duration: 0.24, volume: 0.035, type: 'triangle' },
      crash: { frequency: 150, end: 48, duration: 0.32, volume: 0.045, type: 'sawtooth' },
    };
    const setting = settings[name];
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = setting.type;
    oscillator.frequency.setValueAtTime(setting.frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(setting.end, now + setting.duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(setting.volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + setting.duration);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + setting.duration + 0.02);
  }
}
