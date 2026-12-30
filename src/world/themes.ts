import { Color } from 'three';

export type ThemePalette = {
  name: 'meadow' | 'neon' | 'candy';
  skyTop: Color;
  skyBottom: Color;
  cloud: Color;
  background: Color;
  fog: Color;
  ground: Color;
  meadow: Color[];
  buildings: Color[];
  neon: Color[];
};

function palette(
  name: ThemePalette['name'],
  skyTop: string,
  skyBottom: string,
  cloud: string,
  background: string,
  fog: string,
  ground: string,
  meadow: string[],
  buildings: string[],
  neon: string[],
): ThemePalette {
  return {
    name,
    skyTop: new Color(skyTop),
    skyBottom: new Color(skyBottom),
    cloud: new Color(cloud),
    background: new Color(background),
    fog: new Color(fog),
    ground: new Color(ground),
    meadow: meadow.map((color) => new Color(color)),
    buildings: buildings.map((color) => new Color(color)),
    neon: neon.map((color) => new Color(color)),
  };
}

/** Three playful, smoothly interpolated looks for the endless railway. */
export const THEMES: ThemePalette[] = [
  palette(
    'meadow',
    '#79b8ed',
    '#ffd0c4',
    '#fff4df',
    '#9bc7ed',
    '#d4c4e8',
    '#69a86b',
    ['#55b96f', '#78cc78', '#9bda83'],
    ['#7187b7', '#8b91c2', '#5f9ea8', '#a18ac0'],
    ['#ff8fbf', '#7de2e6', '#ffd37a', '#c2a0ff'],
  ),
  palette(
    'neon',
    '#5569b7',
    '#f3a4c5',
    '#e7c8ef',
    '#777bc0',
    '#a895cf',
    '#4c9b82',
    ['#3fa98a', '#58bd9b', '#7bd0a4'],
    ['#3f5588', '#55669b', '#397b8c', '#70559a'],
    ['#ff6fbf', '#6ff3ed', '#ffd166', '#b58cff'],
  ),
  palette(
    'candy',
    '#79c9e8',
    '#ffe0a8',
    '#fff1d6',
    '#a5d8e8',
    '#efc4d4',
    '#8ab66c',
    ['#8acb6c', '#b3dc79', '#d0e58a'],
    ['#c47f9e', '#d99a83', '#9b83c2', '#7fa8c4'],
    ['#ff9f68', '#ff8fbf', '#ffe08a', '#9fd8ff'],
  ),
];
