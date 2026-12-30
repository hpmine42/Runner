import { SKINS, type SkinId } from '../player/skins';

const PROFILE_KEY = 'subway-runner-profile-v1';
export const XP_PER_LEVEL = 250;
export const DAILY_TARGET = 25;
export const DAILY_REWARD = 50;

type DailyState = {
  date: string;
  coins: number;
  rewarded: boolean;
};

type ProfileData = {
  xp: number;
  coins: number;
  runs: number;
  bestStyle: number;
  selectedSkin: SkinId;
  unlockedSkins: SkinId[];
  daily: DailyState;
};

export type RunRewards = {
  xpEarned: number;
  coinsEarned: number;
  dailyReward: number;
  dailyCompleted: boolean;
  leveledUp: boolean;
  level: number;
  unlockedSkins: SkinId[];
};

function nonNegative(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

function levelForXp(xp: number): number {
  return Math.floor(xp / XP_PER_LEVEL) + 1;
}

function utcDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Persistent, local-only progression and a fresh daily coin challenge. */
export class Profile {
  private data: ProfileData;
  private readonly now: () => Date;

  constructor(now: () => Date = () => new Date()) {
    this.now = now;
    this.data = this.read();
  }

  get xp(): number {
    return this.data.xp;
  }

  get level(): number {
    return levelForXp(this.data.xp);
  }

  get levelProgress(): number {
    return this.data.xp % XP_PER_LEVEL;
  }

  get levelProgressMax(): number {
    return XP_PER_LEVEL;
  }

  get coins(): number {
    return this.data.coins;
  }

  get runs(): number {
    return this.data.runs;
  }

  get bestStyle(): number {
    return this.data.bestStyle;
  }

  get selectedSkin(): SkinId {
    return this.data.selectedSkin;
  }

  get unlockedSkins(): readonly SkinId[] {
    return [...this.data.unlockedSkins];
  }

  get dailyTarget(): number {
    return DAILY_TARGET;
  }

  get dailyReward(): number {
    return DAILY_REWARD;
  }

  get dailyProgress(): number {
    this.ensureDaily();
    return this.data.daily.coins;
  }

  get dailyComplete(): boolean {
    return this.dailyProgress >= DAILY_TARGET;
  }

  get dailyRewarded(): boolean {
    this.ensureDaily();
    return this.data.daily.rewarded;
  }

  isSkinUnlocked(id: SkinId): boolean {
    return this.data.unlockedSkins.includes(id);
  }

  selectSkin(id: SkinId): boolean {
    if (!this.isSkinUnlocked(id)) {
      return false;
    }
    this.data.selectedSkin = id;
    this.persist();
    return true;
  }

  completeRun(score: number, coins: number, style: number): RunRewards {
    this.ensureDaily();
    const normalizedScore = nonNegative(score);
    const normalizedCoins = nonNegative(coins);
    const normalizedStyle = nonNegative(style);
    const xpEarned = normalizedScore + normalizedCoins * 5 + normalizedStyle * 2;
    const previousLevel = this.level;

    this.data.xp += xpEarned;
    this.data.coins += normalizedCoins;
    this.data.runs += 1;
    this.data.bestStyle = Math.max(this.data.bestStyle, normalizedStyle);
    this.data.daily.coins += normalizedCoins;

    let dailyReward = 0;
    if (!this.data.daily.rewarded && this.data.daily.coins >= DAILY_TARGET) {
      this.data.daily.rewarded = true;
      dailyReward = DAILY_REWARD;
      this.data.coins += dailyReward;
    }

    const unlockedSkins: SkinId[] = [];
    for (const skin of SKINS) {
      if (skin.unlockLevel <= this.level && !this.data.unlockedSkins.includes(skin.id)) {
        this.data.unlockedSkins.push(skin.id);
        unlockedSkins.push(skin.id);
      }
    }
    this.persist();

    return {
      xpEarned,
      coinsEarned: normalizedCoins + dailyReward,
      dailyReward,
      dailyCompleted: dailyReward > 0,
      leveledUp: this.level > previousLevel,
      level: this.level,
      unlockedSkins,
    };
  }

  private read(): ProfileData {
    const fallback = this.defaultData();
    try {
      const raw = localStorage.getItem(PROFILE_KEY);
      if (!raw) {
        return fallback;
      }
      const candidate = JSON.parse(raw) as Partial<ProfileData>;
      if (!candidate || typeof candidate !== 'object') {
        return fallback;
      }

      const xp = nonNegative(candidate.xp);
      const level = levelForXp(xp);
      const validIds = new Set(SKINS.map((skin) => skin.id));
      const storedSkins = Array.isArray(candidate.unlockedSkins)
        ? candidate.unlockedSkins.filter((id): id is SkinId => validIds.has(id as SkinId))
        : [];
      const unlockedSkins = new Set<SkinId>(['sunset', ...storedSkins]);
      for (const skin of SKINS) {
        if (skin.unlockLevel <= level) {
          unlockedSkins.add(skin.id);
        }
      }
      const selectedSkin =
        candidate.selectedSkin && unlockedSkins.has(candidate.selectedSkin)
          ? candidate.selectedSkin
          : ('sunset' as SkinId);
      const daily =
        candidate.daily?.date === this.today()
          ? {
              date: this.today(),
              coins: nonNegative(candidate.daily.coins),
              rewarded: candidate.daily.rewarded === true,
            }
          : fallback.daily;

      return {
        xp,
        coins: nonNegative(candidate.coins),
        runs: nonNegative(candidate.runs),
        bestStyle: nonNegative(candidate.bestStyle),
        selectedSkin,
        unlockedSkins: [...unlockedSkins],
        daily,
      };
    } catch {
      return fallback;
    }
  }

  private defaultData(): ProfileData {
    return {
      xp: 0,
      coins: 0,
      runs: 0,
      bestStyle: 0,
      selectedSkin: 'sunset',
      unlockedSkins: ['sunset'],
      daily: { date: this.today(), coins: 0, rewarded: false },
    };
  }

  private ensureDaily(): void {
    const today = this.today();
    if (this.data.daily.date !== today) {
      this.data.daily = { date: today, coins: 0, rewarded: false };
      this.persist();
    }
  }

  private today(): string {
    return utcDate(this.now());
  }

  private persist(): void {
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(this.data));
    } catch {
      // Keep the in-memory profile when storage is unavailable.
    }
  }
}
