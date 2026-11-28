export interface InputCallbacks {
  onPauseToggle: () => void;
  onMuteToggle: () => void;
  onTitleStart: () => void;
  onPointerMove: (clientX: number, clientY: number) => void;
}

export class InputManager {
  private keysHeld = new Set<string>();
  private attackJustPressed = false;
  private dashJustPressed = false;
  private shiftDirJustPressed: -1 | 0 | 1 = 0;
  private interactJustPressed = false;

  public pointerClientX = 0;
  public pointerClientY = 0;
  public pointerNdcX = 0;
  public pointerNdcY = 0;
  public hasPointerMoved = false;

  private canvas: HTMLCanvasElement;
  private callbacks: InputCallbacks;
  private isPlayingGetter: () => boolean;
  private isTitleGetter: () => boolean;

  constructor(
    canvas: HTMLCanvasElement,
    isPlayingGetter: () => boolean,
    isTitleGetter: () => boolean,
    callbacks: InputCallbacks,
  ) {
    this.canvas = canvas;
    this.isPlayingGetter = isPlayingGetter;
    this.isTitleGetter = isTitleGetter;
    this.callbacks = callbacks;

    const rect = canvas.getBoundingClientRect();
    this.pointerClientX = rect.left + rect.width * 0.5;
    this.pointerClientY = rect.top + rect.height * 0.5;

    this.bind();
  }

  private bind(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('blur', this.clearHeld);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('contextmenu', this.handleContextMenu);
    window.removeEventListener('blur', this.clearHeld);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
  }

  public clearHeld = (): void => {
    this.keysHeld.clear();
    this.attackJustPressed = false;
    this.dashJustPressed = false;
    this.shiftDirJustPressed = 0;
    this.interactJustPressed = false;
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.clearHeld();
    }
  };

  private handleContextMenu = (e: MouseEvent): void => {
    if (this.isPlayingGetter()) {
      e.preventDefault();
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;

    if (this.isTitleGetter()) {
      if ((code === 'Enter' || code === 'Space') && !e.repeat) {
        e.preventDefault();
        this.callbacks.onTitleStart();
      }
      return;
    }

    if (!e.repeat) {
      if (code === 'Escape' || code === 'KeyP') {
        e.preventDefault();
        this.callbacks.onPauseToggle();
        return;
      }
      if (code === 'KeyM') {
        this.callbacks.onMuteToggle();
        return;
      }
    }

    if (!this.isPlayingGetter()) return;

    if (code === 'Space') {
      e.preventDefault();
      if (!e.repeat) {
        this.dashJustPressed = true;
      }
    }

    // Q = Previous Weapon (-1), E = Next Weapon (+1)
    if (code === 'KeyQ' && !e.repeat) {
      e.preventDefault();
      this.shiftDirJustPressed = -1;
    } else if (code === 'KeyE' && !e.repeat) {
      e.preventDefault();
      this.shiftDirJustPressed = 1;
    } else if (code === 'KeyF' && !e.repeat) {
      e.preventDefault();
      this.interactJustPressed = true;
    }

    if (
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
      this.keysHeld.add(code);
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private updateNdcFromClient(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.pointerClientX = clientX;
    this.pointerClientY = clientY;
    this.pointerNdcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.hasPointerMoved = true;
  }

  private handleMouseMove = (e: MouseEvent): void => {
    this.updateNdcFromClient(e.clientX, e.clientY);
    this.callbacks.onPointerMove(e.clientX, e.clientY);
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (!this.isPlayingGetter()) return;
    if ((e.target as HTMLElement | null)?.closest('button')) {
      return;
    }
    this.updateNdcFromClient(e.clientX, e.clientY);
    this.callbacks.onPointerMove(e.clientX, e.clientY);

    if (e.button === 0) {
      this.attackJustPressed = true;
    } else if (e.button === 2) {
      e.preventDefault();
      this.dashJustPressed = true;
    }
  };

  public getMoveAxes(): { x: number; y: number } {
    const left = this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft') ? 1 : 0;
    const right = this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight') ? 1 : 0;
    const up = this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp') ? 1 : 0;
    const down = this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown') ? 1 : 0;
    return {
      x: right - left,
      y: up - down,
    };
  }

  public consumeOneShots(): {
    attackPressed: boolean;
    dashPressed: boolean;
    shiftDir: -1 | 0 | 1;
    interactPressed: boolean;
  } {
    const out = {
      attackPressed: this.attackJustPressed,
      dashPressed: this.dashJustPressed,
      shiftDir: this.shiftDirJustPressed,
      interactPressed: this.interactJustPressed,
    };
    this.attackJustPressed = false;
    this.dashJustPressed = false;
    this.shiftDirJustPressed = 0;
    this.interactJustPressed = false;
    return out;
  }
}
