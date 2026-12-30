export type SkinId = 'sunset' | 'mint' | 'berry' | 'gold';

export type SkinDefinition = {
  id: SkinId;
  unlockLevel: number;
  shirt: string;
  pants: string;
  backpack: string;
  accent: string;
  accentEmissive: string;
};

/** Cosmetic unlocks are deliberately separate from gameplay balance. */
export const SKINS: readonly SkinDefinition[] = [
  {
    id: 'sunset',
    unlockLevel: 1,
    shirt: '#f28c45',
    pants: '#263f4d',
    backpack: '#53606b',
    accent: '#83e6ed',
    accentEmissive: '#24616f',
  },
  {
    id: 'mint',
    unlockLevel: 2,
    shirt: '#55d6b0',
    pants: '#24485a',
    backpack: '#315d67',
    accent: '#fff0a6',
    accentEmissive: '#9b8135',
  },
  {
    id: 'berry',
    unlockLevel: 3,
    shirt: '#ff72b6',
    pants: '#40365f',
    backpack: '#69447c',
    accent: '#83e6ed',
    accentEmissive: '#24616f',
  },
  {
    id: 'gold',
    unlockLevel: 5,
    shirt: '#ffd36a',
    pants: '#5b4150',
    backpack: '#8a5b48',
    accent: '#ff8fbf',
    accentEmissive: '#a34e78',
  },
] as const;

export function getSkin(id: SkinId): SkinDefinition {
  return SKINS.find((skin) => skin.id === id) ?? SKINS[0];
}
