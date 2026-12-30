# Runner

**Subway Runner** is a mobile-first 3D endless-runner prototype.

## M1–M5 · World, gameplay, graphics, and publishing foundation

The app includes a Vite + TypeScript shell, a Three.js WebGL2 renderer, a
responsive camera, three railway tracks, and a procedurally built scrolling
city. Track segments are recycled and sleepers use instancing to keep the
preview lightweight.

The player can switch between all three tracks with swipe gestures or the
arrow keys / A and D. Tap or swipe up, W, the up arrow, or Space jumps; swipe
down, S, or the down arrow rolls. Swipes are recognized while the finger is
moving, and the first gesture starts the run and performs its action. Rolling
while airborne cancels the jump and continues
as a controlled dive-roll; the roll finishes smoothly after landing. The
low-poly runner includes a procedural animation rig with articulated knees,
elbows, body lean, head and backpack motion, plus jumping, rolling, air-roll
and crash animations. On supported mobile browsers, short optional vibration
patterns provide action and impact feedback.

The run manager adds procedural barriers, colorful cones, overhead roll gates,
trains, coin lines, and three power-ups: shield, magnet, and boost. Jump over
barriers and cones, roll under gates, and change lanes to avoid trains. Shield
absorbs one impact, magnet pulls nearby coins, and boost adds a short speed
surge. Collisions trigger a short impact and fall sequence before the game-over
dialog fades in; the score grows with distance and collected coins while the world
speed gradually increases. Quick coin chains build a combo multiplier, and every
five-coin chain grants a temporary speed boost. Start and restart controls are
included for testing the gameplay loop.

The graphics pass combines ACES tone mapping, a subtle PMREM environment on
desktop, rounded hero/train geometry, solid rimmed coins, curated emissive
neon, local light pools, restrained Bloom, distance fog, soft shadows, radial
light/particle textures, rail fasteners, detailed train fronts and contact
shadows, pooled particle bursts, and speed-reactive camera and streak effects.
Mobile uses a capped pixel ratio and skips dynamic shadow maps, Bloom, PMREM,
and extra point lights to keep touch input responsive. Three.js is split into
cacheable production chunks.

The mobile art direction uses a wide portrait follow camera that keeps all three
lanes readable, a colorful gradient sky with procedural clouds, instanced trees
and flowers, detailed ballast and railway geometry, and a compact score/coin/speed
HUD. Decorative overhead wires and arches are intentionally removed. Three
sequential track looks add variety: **Meadow** with green scenery, **Neon Nights**
with a city skyline, and **Candy Canyon** with playful candy props. Each look has
its own track colors, obstacle mix, and a compact localized track badge in the HUD.

## Menu, feedback, and publishing

- A compact animated start menu shows the three track worlds, controls,
  highscore, and a persistent sound toggle.
- **How to play** opens an accessible guide with the shield, magnet, boost,
  and jump → midair-roll → immediate-jump combo explained in DE and EN.
- Procedural WebAudio effects cover start, jump, roll, coins, power-ups, and
  crashes without external audio assets; unsupported browsers stay silent.
- German and English UI with a persistent language choice.
- Local progression in `localStorage` (`subway-runner-profile-v1`): XP, levels,
  a persistent coin bank, four unlockable cosmetic runner skins, and a fresh
  daily coin challenge. No account or network service is required.
- Jump → midair-roll → jump style chains award trick bonuses and build a
  visible style multiplier; the best chain is saved with each run.
- A larger, tactile profile panel makes XP, coin rewards, daily progress, and
  skin unlocks easy to reach on touch devices.
- Local highscore storage in `localStorage` (`subway-runner-highscore`).
- Installable PWA manifest, icons, and an offline service worker.
- GitHub Actions workflow for building and deploying `dist` to GitHub Pages
  on pushes to `main` (`.github/workflows/deploy.yml`).

## Run and deploy

```sh
npm ci
npm run dev
```

Create and serve a production build with:

```sh
npm run build
npm run preview
```

The service worker is intentionally registered only in production builds so it
does not interfere with Vite HMR. For the GitHub Pages deployment, select
**GitHub Actions** as the Pages source in the repository settings.
