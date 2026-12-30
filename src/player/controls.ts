import type { PlayerAction } from './types';

type PointerStart = {
  id: number;
  x: number;
  y: number;
};

const SWIPE_THRESHOLD = 20;
const INTERACTIVE_SELECTOR =
  'button, a, input, textarea, select, [contenteditable="true"], [role="dialog"]';

function isInteractiveTarget(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest(INTERACTIVE_SELECTOR));
}

function directionAction(deltaX: number, deltaY: number): PlayerAction {
  if (Math.abs(deltaX) > Math.abs(deltaY)) {
    return deltaX < 0 ? 'left' : 'right';
  }
  return deltaY < 0 ? 'jump' : 'roll';
}

/** Immediate keyboard, tap and pointer-swipe input for the runner. */
export class PlayerControls {
  private start: PointerStart | null = null;

  constructor(
    private readonly target: HTMLElement,
    private readonly onAction: (action: PlayerAction) => void,
  ) {
    target.addEventListener('pointerdown', this.onPointerDown, { passive: false });
    window.addEventListener('pointermove', this.onPointerMove, { passive: false });
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerCancel);
    window.addEventListener('keydown', this.onKeyDown);
  }

  dispose(): void {
    this.target.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerCancel);
    window.removeEventListener('keydown', this.onKeyDown);
    this.start = null;
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (
      !event.isPrimary ||
      (event.pointerType === 'mouse' && event.button !== 0) ||
      isInteractiveTarget(event.target) ||
      this.start
    ) {
      return;
    }

    this.start = { id: event.pointerId, x: event.clientX, y: event.clientY };
    if (event.pointerType !== 'mouse' && event.cancelable) {
      event.preventDefault();
    }
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    const start = this.start;
    if (!start || event.pointerId !== start.id) {
      return;
    }

    const deltaX = event.clientX - start.x;
    const deltaY = event.clientY - start.y;
    if (Math.max(Math.abs(deltaX), Math.abs(deltaY)) < SWIPE_THRESHOLD) {
      return;
    }

    // Fire as soon as the gesture is recognizable, not after the finger lifts.
    this.start = null;
    if (event.cancelable) {
      event.preventDefault();
    }
    this.onAction(directionAction(deltaX, deltaY));
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    const start = this.start;
    if (!start || event.pointerId !== start.id) {
      return;
    }

    this.start = null;
    const deltaX = event.clientX - start.x;
    const deltaY = event.clientY - start.y;
    if (Math.max(Math.abs(deltaX), Math.abs(deltaY)) < SWIPE_THRESHOLD) {
      // A tap is a fast jump; swipes still use their dominant direction.
      this.onAction('jump');
      return;
    }

    // Fallback for browsers that do not deliver pointermove before pointerup.
    this.onAction(directionAction(deltaX, deltaY));
  };

  private readonly onPointerCancel = (event: PointerEvent): void => {
    if (this.start?.id === event.pointerId) {
      this.start = null;
    }
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat) {
      return;
    }
    if (event.target instanceof HTMLElement) {
      const formField = event.target.closest('input, textarea, select, [contenteditable="true"]');
      const button = event.target.closest('button');
      const dialog = event.target.closest('[role="dialog"]');
      if (
        formField ||
        dialog ||
        (button && (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar'))
      ) {
        return;
      }
    }

    const actions: Record<string, PlayerAction> = {
      arrowleft: 'left',
      a: 'left',
      arrowright: 'right',
      d: 'right',
      arrowup: 'jump',
      w: 'jump',
      ' ': 'jump',
      arrowdown: 'roll',
      s: 'roll',
    };
    const action = actions[event.key.toLowerCase()];

    if (action) {
      event.preventDefault();
      this.onAction(action);
    }
  };
}
