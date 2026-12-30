const HIGHSCORE_KEY = 'subway-runner-highscore';

/** Local-only highscore storage with safe fallbacks for privacy modes. */
export class Highscore {
  private bestScore: number;

  constructor() {
    this.bestScore = this.read();
  }

  get value(): number {
    return this.bestScore;
  }

  submit(score: number): boolean {
    const normalized = Number.isFinite(score) ? Math.max(0, Math.floor(score)) : 0;
    if (normalized <= this.bestScore) {
      return false;
    }

    this.bestScore = normalized;
    try {
      localStorage.setItem(HIGHSCORE_KEY, String(this.bestScore));
    } catch {
      // Keep the in-memory record when persistent storage is unavailable.
    }
    return true;
  }

  private read(): number {
    try {
      const stored = Number(localStorage.getItem(HIGHSCORE_KEY));
      return Number.isFinite(stored) && stored > 0 ? Math.floor(stored) : 0;
    } catch {
      return 0;
    }
  }
}
