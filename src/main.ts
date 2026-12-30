import './style.css';
import { GameManager } from './game/GameManager';
import { Highscore } from './game/Highscore';
import { Profile } from './game/Profile';
import { SoundFX } from './game/SoundFX';
import { I18n } from './i18n';
import { PlayerControls } from './player/controls';
import { SKINS, type SkinId } from './player/skins';
import { registerServiceWorker } from './pwa';
import { RunnerWorld } from './world/RunnerWorld';

const app = document.querySelector<HTMLElement>('#app');
const container = document.querySelector<HTMLElement>('#scene');
const loading = document.querySelector<HTMLElement>('#loading');
const statusLabel = document.querySelector<HTMLElement>('#status-label');
const laneLabel = document.querySelector<HTMLElement>('#lane-label');
const actionLabel = document.querySelector<HTMLElement>('#action-label');
const actionFeedback = document.querySelector<HTMLElement>('#action-feedback');
const actionFeedbackLabel = document.querySelector<HTMLElement>('#action-feedback-label');
const hud = document.querySelector<HTMLElement>('#hud');
const scoreLabel = document.querySelector<HTMLElement>('#score-label');
const coinLabel = document.querySelector<HTMLElement>('#coin-label');
const speedLabel = document.querySelector<HTMLElement>('#speed-label');
const comboItem = document.querySelector<HTMLElement>('#combo-item');
const comboLabel = document.querySelector<HTMLElement>('#combo-label');
const powerupItem = document.querySelector<HTMLElement>('#powerup-item');
const powerupLabel = document.querySelector<HTMLElement>('#powerup-label');
const trackBadge = document.querySelector<HTMLElement>('#track-badge');
const trackLabel = document.querySelector<HTMLElement>('#track-label');
const highscoreLabel = document.querySelector<HTMLElement>('#highscore-label');
const gameOver = document.querySelector<HTMLElement>('#game-over');
const howToPanel = document.querySelector<HTMLElement>('#how-to');
const howToButton = document.querySelector<HTMLButtonElement>('#how-to-button');
const howToClose = document.querySelector<HTMLButtonElement>('#how-to-close');
const howToDone = document.querySelector<HTMLButtonElement>('#how-to-done');
const soundToggle = document.querySelector<HTMLButtonElement>('#sound-toggle');
const profileButton = document.querySelector<HTMLButtonElement>('#profile-button');
const profilePanel = document.querySelector<HTMLElement>('#profile-panel');
const profileClose = document.querySelector<HTMLButtonElement>('#profile-close');
const profileDone = document.querySelector<HTMLButtonElement>('#profile-done');
const menuLevel = document.querySelector<HTMLElement>('#menu-level');
const profileLevel = document.querySelector<HTMLElement>('#profile-level');
const profileXpLabel = document.querySelector<HTMLElement>('#profile-xp-label');
const profileXpFill = document.querySelector<HTMLElement>('#profile-xp-fill');
const profileCoins = document.querySelector<HTMLElement>('#profile-coins');
const profileRuns = document.querySelector<HTMLElement>('#profile-runs');
const profileBestStyle = document.querySelector<HTMLElement>('#profile-best-style');
const dailyLabel = document.querySelector<HTMLElement>('#daily-label');
const dailyRewardLabel = document.querySelector<HTMLElement>('#daily-reward-label');
const dailyProgressFill = document.querySelector<HTMLElement>('#daily-progress-fill');
const dailyProgressLabel = document.querySelector<HTMLElement>('#daily-progress-label');
const dailyStatus = document.querySelector<HTMLElement>('#daily-status');
const skinOptions = document.querySelector<HTMLElement>('#skin-options');
const styleToast = document.querySelector<HTMLElement>('#style-toast');
const styleToastLabel = document.querySelector<HTMLElement>('#style-toast-label');
const finalScore = document.querySelector<HTMLElement>('#final-score');
const finalCoins = document.querySelector<HTMLElement>('#final-coins');
const finalHighscore = document.querySelector<HTMLElement>('#final-highscore');
const finalStyle = document.querySelector<HTMLElement>('#final-style');
const runReward = document.querySelector<HTMLElement>('#run-reward');
const newHighscore = document.querySelector<HTMLElement>('#new-highscore');
const startButton = document.querySelector<HTMLButtonElement>('#start-button');
const restartButton = document.querySelector<HTMLButtonElement>('#restart-button');
const gameOverProfileButton = document.querySelector<HTMLButtonElement>('#game-over-profile-button');
const languageToggle = document.querySelector<HTMLButtonElement>('#language-toggle');
const errorPanel = document.querySelector<HTMLElement>('#error');
const errorMessage = document.querySelector<HTMLElement>('#error-message');
const i18n = new I18n();
const highscore = new Highscore();
const profile = new Profile();
const sound = new SoundFX();

const vibrate = (pattern: number | number[]): void => {
  if (typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Vibration is optional and may be blocked by the browser.
    }
  }
};

i18n.apply();

if (!container) {
  throw new Error('The scene container is missing.');
}

try {
  const world = new RunnerWorld(container);
  const game = new GameManager(world);
  world.player.setSkin(profile.selectedSkin);

  const skinNameKeys = {
    sunset: 'skinSunset',
    mint: 'skinMint',
    berry: 'skinBerry',
    gold: 'skinGold',
  } as const;
  const applySkin = (id: SkinId): void => world.player.setSkin(id);

  const updateProfileInterface = (): void => {
    if (menuLevel) menuLevel.textContent = String(profile.level);
    if (profileLevel) profileLevel.textContent = String(profile.level);
    if (profileXpLabel) {
      profileXpLabel.textContent = `${profile.levelProgress} / ${profile.levelProgressMax} XP`;
    }
    if (profileXpFill) {
      profileXpFill.style.width = `${(profile.levelProgress / profile.levelProgressMax) * 100}%`;
    }
    if (profileCoins) profileCoins.textContent = String(profile.coins);
    if (profileRuns) profileRuns.textContent = String(profile.runs);
    if (profileBestStyle) profileBestStyle.textContent = String(profile.bestStyle);
    if (dailyLabel) {
      dailyLabel.textContent = `${i18n.t('dailyCollect')} ${profile.dailyTarget} ${i18n.t('coins')}`;
    }
    if (dailyRewardLabel) dailyRewardLabel.textContent = `+${profile.dailyReward}`;
    const dailyProgress = Math.min(profile.dailyProgress, profile.dailyTarget);
    if (dailyProgressFill) {
      dailyProgressFill.style.width = `${(dailyProgress / profile.dailyTarget) * 100}%`;
    }
    if (dailyProgressLabel) dailyProgressLabel.textContent = `${dailyProgress} / ${profile.dailyTarget}`;
    if (dailyStatus) {
      dailyStatus.textContent = profile.dailyRewarded
        ? i18n.t('dailyClaimed')
        : profile.dailyComplete
          ? i18n.t('dailyDone')
          : i18n.t('dailyActive');
      dailyStatus.classList.toggle('is-complete', profile.dailyComplete);
    }
    skinOptions?.querySelectorAll<HTMLButtonElement>('[data-skin]').forEach((button) => {
      const id = button.dataset.skin as SkinId;
      const unlocked = profile.isSkinUnlocked(id);
      button.disabled = !unlocked;
      button.classList.toggle('is-selected', profile.selectedSkin === id);
      button.setAttribute('aria-pressed', String(profile.selectedSkin === id));
    });
  };

  const renderSkinOptions = (): void => {
    if (!skinOptions) return;
    skinOptions.replaceChildren();
    for (const skin of SKINS) {
      const unlocked = profile.isSkinUnlocked(skin.id);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'skin-option';
      button.dataset.skin = skin.id;
      button.disabled = !unlocked;
      button.setAttribute('aria-pressed', String(profile.selectedSkin === skin.id));
      button.setAttribute(
        'aria-label',
        `${i18n.t(skinNameKeys[skin.id])}${unlocked ? '' : ` · ${i18n.t('locked')}`}`,
      );
      button.classList.toggle('is-selected', profile.selectedSkin === skin.id);

      const swatch = document.createElement('span');
      swatch.className = 'skin-swatch';
      swatch.style.setProperty('--skin-color', skin.shirt);
      swatch.setAttribute('aria-hidden', 'true');
      const name = document.createElement('span');
      name.className = 'skin-name';
      name.textContent = i18n.t(skinNameKeys[skin.id]);
      button.append(swatch, name);
      if (!unlocked) {
        const lock = document.createElement('small');
        lock.className = 'skin-lock';
        lock.textContent = i18n.t('locked');
        button.append(lock);
      }
      button.addEventListener('click', () => {
        if (!profile.selectSkin(skin.id)) return;
        applySkin(skin.id);
        renderSkinOptions();
        updateProfileInterface();
        sound.unlock();
        sound.play('power');
        vibrate(6);
      });
      skinOptions.append(button);
    }
  };

  renderSkinOptions();
  updateProfileInterface();

  const start = (withFeedback = true): void => {
    if (howToPanel) {
      howToPanel.hidden = true;
    }
    if (profilePanel) {
      profilePanel.hidden = true;
    }
    applySkin(profile.selectedSkin);
    sound.unlock();
    sound.play('start');
    game.start();
    if (withFeedback && game.state === 'running') {
      vibrate(8);
    }
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  };
  const openHowTo = (): void => {
    if (!howToPanel || game.state !== 'ready') {
      return;
    }
    howToPanel.hidden = false;
    howToClose?.focus();
  };
  const closeHowTo = (): void => {
    if (!howToPanel) {
      return;
    }
    howToPanel.hidden = true;
    howToButton?.focus();
  };
  const isModalOpen = (): boolean =>
    Boolean((howToPanel && !howToPanel.hidden) || (profilePanel && !profilePanel.hidden));
  const openProfile = (): void => {
    if (!profilePanel || game.isCrashing || (game.state !== 'ready' && game.state !== 'gameover')) {
      return;
    }
    renderSkinOptions();
    updateProfileInterface();
    profilePanel.hidden = false;
    profileClose?.focus();
  };
  const closeProfile = (): void => {
    if (!profilePanel) return;
    profilePanel.hidden = true;
    if (game.state === 'gameover') {
      gameOverProfileButton?.focus();
    } else {
      profileButton?.focus();
    }
  };
  const updateSoundButton = (): void => {
    if (!soundToggle) {
      return;
    }
    soundToggle.textContent = i18n.t(sound.isMuted ? 'soundOff' : 'soundOn');
    soundToggle.setAttribute('aria-pressed', String(!sound.isMuted));
    soundToggle.setAttribute('aria-label', i18n.t('sound'));
  };
  updateSoundButton();
  const controls = new PlayerControls(app ?? container, (action) => {
    if (isModalOpen()) {
      return;
    }
    // The first gesture both starts the run and performs its action.
    if (game.state === 'ready') {
      start(false);
    }
    if (game.state !== 'running') {
      return;
    }

    const previousLane = world.player.lane;
    const wasRolling = world.player.isRolling;
    const wasJumpAvailable = world.player.canJump;
    sound.unlock();
    game.handleAction(action);
    if (game.state !== 'running') {
      return;
    }

    const accepted =
      action === 'left' || action === 'right'
        ? world.player.lane !== previousLane
        : action === 'jump'
          ? wasJumpAvailable && world.player.isJumping
          : !wasRolling && world.player.isRolling;
    if (accepted) {
      const airRoll = action === 'roll' && world.player.isAirRolling;
      vibrate(airRoll ? [8, 25, 12] : action === 'jump' ? 10 : 6);
      if (action === 'jump') {
        sound.play('jump');
      } else if (action === 'roll') {
        sound.play('roll');
      }
    }
  });
  const onEnter = (event: KeyboardEvent): void => {
    const targetIsButton =
      event.target instanceof HTMLElement && Boolean(event.target.closest('button'));
    if (
      event.key === 'Enter' &&
      (game.state === 'ready' || game.state === 'gameover') &&
      !game.isCrashing &&
      !targetIsButton &&
      (!howToPanel || howToPanel.hidden) &&
      (!profilePanel || profilePanel.hidden)
    ) {
      event.preventDefault();
      start();
    }
  };
  const onEscape = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return;
    if (profilePanel && !profilePanel.hidden) {
      event.preventDefault();
      closeProfile();
    } else if (howToPanel && !howToPanel.hidden) {
      event.preventDefault();
      closeHowTo();
    }
  };
  const onHowToBackdrop = (event: MouseEvent): void => {
    if (event.target === howToPanel) {
      closeHowTo();
    }
  };
  const onProfileBackdrop = (event: MouseEvent): void => {
    if (event.target === profilePanel) {
      closeProfile();
    }
  };
  const onStartClick = (): void => start();
  startButton?.addEventListener('click', onStartClick);
  restartButton?.addEventListener('click', onStartClick);
  howToButton?.addEventListener('click', openHowTo);
  profileButton?.addEventListener('click', openProfile);
  gameOverProfileButton?.addEventListener('click', openProfile);
  profileClose?.addEventListener('click', closeProfile);
  profileDone?.addEventListener('click', closeProfile);
  profilePanel?.addEventListener('click', onProfileBackdrop);
  howToClose?.addEventListener('click', closeHowTo);
  howToDone?.addEventListener('click', closeHowTo);
  howToPanel?.addEventListener('click', onHowToBackdrop);
  window.addEventListener('keydown', onEnter);
  window.addEventListener('keydown', onEscape);
  registerServiceWorker();

  let previousState = '';
  let previousStatus = '';
  let previousLane = -1;
  let previousAction = '';
  let previousTheme = '';
  let previousCoins = 0;
  let previousPowerUp = '';
  let previousGameOverVisible = false;
  let highscoreSubmitted = false;
  let previousTime = performance.now();
  let animationFrame = 0;
  let firstFrame = true;
  let wasCrashing = false;
  let disposed = false;

  const updateInterface = (): void => {
    const state = game.state;
    const crashing = game.isCrashing;
    const showGameOver = state === 'gameover' && !crashing;

    if (state !== previousState) {
      previousState = state;
      if (state === 'running') {
        highscoreSubmitted = false;
        previousCoins = 0;
        previousPowerUp = '';
        previousGameOverVisible = false;
      }
      app?.classList.toggle('is-playing', state !== 'ready');
      app?.classList.toggle('is-running', state === 'running');
      if (hud) {
        hud.hidden = false;
      }
    }
    app?.classList.toggle('is-crashing', crashing);
    if (gameOver) {
      gameOver.hidden = !showGameOver;
    }

    const statusKey =
      state === 'ready'
        ? 'ready'
        : crashing
          ? 'crashing'
          : state === 'running'
            ? 'running'
            : 'gameOverStatus';
    if (statusKey !== previousStatus) {
      previousStatus = statusKey;
      if (statusLabel) {
        statusLabel.textContent = i18n.t(statusKey);
      }
    }

    if (showGameOver && !previousGameOverVisible) {
      previousGameOverVisible = true;
      if (!highscoreSubmitted) {
        highscoreSubmitted = true;
        const isNewHighscore = highscore.submit(game.score);
        if (newHighscore) {
          newHighscore.hidden = !isNewHighscore;
        }
      }
      if (finalScore) {
        finalScore.textContent = game.score.toString().padStart(6, '0');
      }
      if (finalCoins) {
        finalCoins.textContent = game.coins.toString().padStart(2, '0');
      }
      if (finalStyle) {
        finalStyle.textContent = String(game.bestStyleChain);
      }
      const rewards = profile.completeRun(game.score, game.coins, game.bestStyleChain);
      if (runReward) {
        runReward.hidden = false;
        const parts = [`+${rewards.xpEarned} XP`, `+${game.coins} ${i18n.t('coins')}`];
        if (rewards.dailyReward > 0) {
          parts.push(`+${rewards.dailyReward} ${i18n.t('dailyReward')}`);
        }
        if (rewards.leveledUp) {
          parts.push(i18n.t('levelUp'));
        }
        if (rewards.unlockedSkins.length > 0) {
          const names = rewards.unlockedSkins.map((id) => i18n.t(skinNameKeys[id]));
          parts.push(`${i18n.t('newSkin')}: ${names.join(', ')}`);
        }
        runReward.textContent = parts.join(' · ');
        sound.play(rewards.leveledUp ? 'power' : 'coin');
        vibrate(rewards.leveledUp ? [18, 35, 18] : 12);
      }
      updateProfileInterface();
      if (rewards.unlockedSkins.length > 0) {
        renderSkinOptions();
      }
      restartButton?.focus();
    } else if (!showGameOver) {
      previousGameOverVisible = false;
    }

    const formattedHighscore = highscore.value.toString().padStart(6, '0');
    if (highscoreLabel) {
      highscoreLabel.textContent = formattedHighscore;
    }
    if (finalHighscore) {
      finalHighscore.textContent = formattedHighscore;
    }
    if (newHighscore && !showGameOver) {
      newHighscore.hidden = true;
    }

    if (scoreLabel) {
      scoreLabel.textContent = game.score.toString().padStart(6, '0');
    }
    if (coinLabel) {
      coinLabel.textContent = game.coins.toString().padStart(2, '0');
    }
    if (game.coins !== previousCoins) {
      if (game.coins > previousCoins) {
        sound.play('coin');
      }
      previousCoins = game.coins;
    }
    const powerUpKind = game.activePowerUp?.kind ?? '';
    if (powerUpKind && powerUpKind !== previousPowerUp) {
      sound.play('power');
    }
    previousPowerUp = powerUpKind;
    if (speedLabel) {
      speedLabel.textContent = `${(game.speed / 6).toFixed(1)}×`;
      speedLabel.classList.toggle('is-boosting', game.isBoosting);
    }
    if (comboItem) {
      comboItem.hidden = state !== 'running' || game.comboMultiplier <= 1;
    }
    if (comboLabel) {
      comboLabel.textContent = `×${game.comboMultiplier}`;
    }
    if (styleToast) {
      styleToast.hidden = state !== 'running' || game.styleChain < 2;
      if (styleToastLabel) styleToastLabel.textContent = `×${game.styleMultiplier}`;
    }
    const activePowerUp = game.activePowerUp;
    if (powerupItem) {
      powerupItem.hidden = state !== 'running' || !activePowerUp;
    }
    if (powerupLabel && activePowerUp) {
      const powerKey =
        activePowerUp.kind === 'shield'
          ? 'shieldPower'
          : activePowerUp.kind === 'magnet'
            ? 'magnetPower'
            : 'boostPower';
      powerupLabel.textContent = `${i18n.t(powerKey)} ${Math.ceil(activePowerUp.remaining)}s`;
    }

    const themeKey =
      world.themeName === 'neon'
        ? 'trackNeon'
        : world.themeName === 'candy'
          ? 'trackCandy'
          : 'trackMeadow';
    if (trackBadge) {
      trackBadge.dataset.theme = world.themeName;
    }
    if (trackLabel && themeKey !== previousTheme) {
      previousTheme = themeKey;
      trackLabel.textContent = i18n.t(themeKey);
    }

    const lane = world.player.lane;
    const laneKey = lane === 0 ? 'leftTrack' : lane === 1 ? 'centerTrack' : 'rightTrack';
    if (lane !== previousLane) {
      previousLane = lane;
      if (laneLabel) {
        laneLabel.textContent = i18n.t(laneKey);
      }
    }

    const actionKey =
      state === 'ready'
        ? 'ready'
        : crashing
          ? 'crashing'
          : state === 'gameover'
            ? 'stopped'
            : world.player.isAirRolling
              ? 'airRolling'
              : world.player.isRolling
                ? 'rolling'
                : world.player.isJumping
                  ? 'jumping'
                  : 'running';
    if (actionFeedback) {
      actionFeedback.hidden = !(crashing || (state === 'running' && actionKey !== 'running'));
    }
    if (actionKey !== previousAction) {
      previousAction = actionKey;
      if (actionLabel) {
        actionLabel.textContent = i18n.t(actionKey);
      }
      if (actionFeedbackLabel) {
        actionFeedbackLabel.textContent = i18n.t(actionKey);
      }
    }
  };

  const onSoundToggle = (): void => {
    const enabled = sound.toggle();
    if (enabled) {
      sound.unlock();
      sound.play('start');
    }
    updateSoundButton();
  };
  soundToggle?.addEventListener('click', onSoundToggle);
  const onLanguageToggle = (): void => {
    i18n.toggle();
    updateSoundButton();
    // Force dynamic labels to be rendered in the newly selected language.
    previousState = '';
    previousStatus = '';
    previousLane = -1;
    previousAction = '';
    previousTheme = '';
    renderSkinOptions();
    updateProfileInterface();
    updateInterface();
  };
  languageToggle?.addEventListener('click', onLanguageToggle);

  const frame = (time: number): void => {
    if (disposed) {
      return;
    }
    const delta = (time - previousTime) / 1000;
    previousTime = time;

    game.update(delta);
    if (game.isCrashing && !wasCrashing) {
      vibrate([35, 45, 90]);
      sound.play('crash');
    }
    wasCrashing = game.isCrashing;
    world.render();
    updateInterface();

    if (firstFrame) {
      firstFrame = false;
      loading?.classList.add('is-hidden');
    }

    if (!disposed) {
      animationFrame = requestAnimationFrame(frame);
    }
  };

  const stopLoop = (): void => {
    if (animationFrame !== 0) {
      cancelAnimationFrame(animationFrame);
    }
    animationFrame = 0;
  };
  const resumeLoop = (): void => {
    if (disposed || animationFrame !== 0 || document.hidden) {
      return;
    }
    // Do not simulate the time spent in a background tab or app switcher.
    previousTime = performance.now();
    animationFrame = requestAnimationFrame(frame);
  };
  const onPageHide = (event: PageTransitionEvent): void => {
    stopLoop();
    // A persisted pagehide is a BFCache suspension, not a reason to destroy
    // the renderer and controls that pageshow will need again.
    if (!event.persisted) {
      cleanup();
    }
  };
  const onPageShow = (): void => {
    resumeLoop();
  };
  const onVisibilityChange = (): void => {
    if (document.hidden) {
      stopLoop();
    } else {
      resumeLoop();
    }
  };
  const cleanup = (): void => {
    if (disposed) {
      return;
    }
    disposed = true;
    stopLoop();
    controls.dispose();
    game.dispose();
    world.dispose();
    startButton?.removeEventListener('click', onStartClick);
    restartButton?.removeEventListener('click', onStartClick);
    howToButton?.removeEventListener('click', openHowTo);
    profileButton?.removeEventListener('click', openProfile);
    gameOverProfileButton?.removeEventListener('click', openProfile);
    profileClose?.removeEventListener('click', closeProfile);
    profileDone?.removeEventListener('click', closeProfile);
    howToClose?.removeEventListener('click', closeHowTo);
    howToDone?.removeEventListener('click', closeHowTo);
    howToPanel?.removeEventListener('click', onHowToBackdrop);
    profilePanel?.removeEventListener('click', onProfileBackdrop);
    soundToggle?.removeEventListener('click', onSoundToggle);
    languageToggle?.removeEventListener('click', onLanguageToggle);
    sound.dispose();
    window.removeEventListener('keydown', onEnter);
    window.removeEventListener('keydown', onEscape);
    window.removeEventListener('pagehide', onPageHide);
    window.removeEventListener('pageshow', onPageShow);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };

  window.addEventListener('pagehide', onPageHide);
  window.addEventListener('pageshow', onPageShow);
  document.addEventListener('visibilitychange', onVisibilityChange);
  if (!document.hidden) {
    animationFrame = requestAnimationFrame(frame);
  }
} catch (cause) {
  console.error('Unable to initialize the 3D world.', cause);
  loading?.classList.add('is-hidden');
  if (errorPanel) {
    errorPanel.hidden = false;
  }
  if (errorMessage) {
    errorMessage.textContent = i18n.t('errorMessage');
  }
}
