/** Touch input: invisible floating joystick on the left half, hold-buttons on the right. */
export interface Tap {
  x: number;
  y: number;
}

export class Input {
  joyId: number | null = null;
  /** v1.53: what kind of pointer holds the joystick, so a touch-only safety net never lets go of a mouse drag */
  private joyType = "";
  ox = 0;
  oy = 0;
  jx = 0;
  jy = 0;
  readonly radius = 56;
  attack = false;
  skills = [false, false, false];
  /** presses since the last game step, so a tap shorter than one frame still counts */
  pressedSkills = [false, false, false];
  pressedAttack = false;
  taps: Tap[] = [];
  private starts = new Map<number, { x: number; y: number; t: number; moved: boolean }>();
  onFirstTouch: (() => void) | null = null;
  onJoyChange: (() => void) | null = null;
  enabled = true;

  constructor(private surface: HTMLElement) {
    surface.addEventListener("pointerdown", (e) => this.down(e), { passive: false });
    surface.addEventListener("pointermove", (e) => this.move(e), { passive: false });
    surface.addEventListener("pointerup", (e) => this.up(e), { passive: false });
    surface.addEventListener("pointercancel", (e) => this.up(e, true), { passive: false });
    // v1.53: iPhone Safari sometimes never sends the pointerup/pointercancel (a system swipe, a notification, the app
    // going to the background mid-touch). The joystick then stayed held and the hero ran one way. Let go on every other sign.
    surface.addEventListener("lostpointercapture", (e) => this.lost(e));
    if (typeof window !== "undefined") {
      const noTouch = (e: TouchEvent) => {
        if (e.touches.length === 0) this.releaseAll(true);
      };
      window.addEventListener("touchend", noTouch, { capture: true, passive: true });
      window.addEventListener("touchcancel", noTouch, { capture: true, passive: true });
      window.addEventListener("blur", () => this.releaseAll());
      window.addEventListener("pagehide", () => this.releaseAll());
    }
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => document.hidden && this.releaseAll());
  }

  /** v1.53: the pointer that held the joystick is gone without a pointerup */
  private lost(e: PointerEvent) {
    this.starts.delete(e.pointerId);
    if (e.pointerId === this.joyId) this.releaseJoy();
  }

  private releaseJoy() {
    if (this.joyId === null) return;
    this.joyId = null;
    this.joyType = "";
    this.onJoyChange?.();
  }

  /** v1.53: no finger can be down any more (page hidden, window lost focus, or the last touch ended): let go of everything */
  releaseAll(touchOnly = false) {
    if (touchOnly && this.joyType !== "touch" && this.joyId !== null) return;
    this.starts.clear();
    this.releaseJoy();
    this.attack = false;
    this.skills = [false, false, false];
  }

  private down(e: PointerEvent) {
    e.preventDefault();
    this.onFirstTouch?.();
    if (!this.enabled) return;
    this.starts.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), moved: false });
    try {
      this.surface.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic pointers */
    }
    if (this.joyId === null && e.clientX < window.innerWidth * 0.5) {
      this.joyId = e.pointerId;
      this.joyType = e.pointerType;
      this.ox = this.jx = e.clientX;
      this.oy = this.jy = e.clientY;
      this.onJoyChange?.();
    }
  }

  private move(e: PointerEvent) {
    e.preventDefault();
    const s = this.starts.get(e.pointerId);
    if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 12) s.moved = true;
    if (e.pointerId !== this.joyId) return;
    this.jx = e.clientX;
    this.jy = e.clientY;
    // drag the origin along if the thumb travels past the rim
    const dx = this.jx - this.ox;
    const dy = this.jy - this.oy;
    const d = Math.hypot(dx, dy);
    if (d > this.radius) {
      this.ox = this.jx - (dx / d) * this.radius;
      this.oy = this.jy - (dy / d) * this.radius;
    }
    this.onJoyChange?.();
  }

  private up(e: PointerEvent, cancel = false) {
    e.preventDefault();
    const s = this.starts.get(e.pointerId);
    this.starts.delete(e.pointerId);
    if (s && !cancel && !s.moved && performance.now() - s.t < 350) this.taps.push({ x: e.clientX, y: e.clientY });
    if (e.pointerId === this.joyId) this.releaseJoy();
  }

  /** Normalized joystick vector in screen space. */
  vector(): { mx: number; my: number; mag: number } {
    if (this.joyId === null) return { mx: 0, my: 0, mag: 0 };
    const dx = this.jx - this.ox;
    const dy = this.jy - this.oy;
    const d = Math.hypot(dx, dy);
    if (d < 7) return { mx: 0, my: 0, mag: 0 };
    return { mx: dx / d, my: dy / d, mag: Math.min(1, d / (this.radius * 0.7)) };
  }

  reset() {
    this.joyId = null;
    this.joyType = "";
    this.attack = false;
    this.skills = [false, false, false];
    this.pressedSkills = [false, false, false];
    this.pressedAttack = false;
    this.starts.clear();
    this.taps = [];
    this.onJoyChange?.();
  }

  /** Make an element a hold button that sets a flag while pressed. */
  static holdButton(el: HTMLElement, set: (v: boolean) => void, onPress?: () => void) {
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      el.classList.add("pressed");
      set(true);
      onPress?.();
    });
    const off = (e: PointerEvent) => {
      e.preventDefault();
      el.classList.remove("pressed");
      set(false);
    };
    el.addEventListener("pointerup", off);
    el.addEventListener("pointercancel", off);
    el.addEventListener("lostpointercapture", off);
  }

  /** A tap button (fires once on press). */
  static tapButton(el: HTMLElement, fn: () => void) {
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      el.classList.add("pressed");
      fn();
    });
    const off = () => el.classList.remove("pressed");
    el.addEventListener("pointerup", off);
    el.addEventListener("pointercancel", off);
    el.addEventListener("pointerleave", off);
  }
}
