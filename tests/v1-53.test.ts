// v1.53: the joystick lets go when the browser never sends a pointerup (iPhone Safari after a system swipe,
// a notification, or the app going to the background mid-touch). The hero used to keep running one way.
import { describe, expect, it, vi } from "vitest";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import swSrc from "../public/sw.js?raw";

type Fn = (e: unknown) => void;
function fakeTarget() {
  const m = new Map<string, Fn[]>();
  return {
    addEventListener: (t: string, f: Fn) => m.set(t, [...(m.get(t) ?? []), f]),
    fire: (t: string, e: unknown = {}) => (m.get(t) ?? []).forEach((f) => f(e)),
    clientWidth: 852,
    setPointerCapture: () => {},
  };
}
async function setup() {
  const win = fakeTarget();
  const doc = { ...fakeTarget(), hidden: false };
  vi.stubGlobal("window", Object.assign(win, { innerWidth: 852 }));
  vi.stubGlobal("document", doc);
  vi.stubGlobal("performance", { now: () => 0 });
  const { Input } = await import("../src/input");
  const surface = fakeTarget();
  const input = new Input(surface as unknown as HTMLElement);
  const press = (id: number, x: number, type = "touch") =>
    surface.fire("pointerdown", { pointerId: id, clientX: x, clientY: 200, pointerType: type, preventDefault() {} });
  const drag = (id: number, x: number) => surface.fire("pointermove", { pointerId: id, clientX: x, clientY: 200, preventDefault() {} });
  return { input, surface, win, doc, press, drag };
}
const held = (i: { vector(): { mag: number } }) => i.vector().mag > 0;

describe("v1.53 release", () => {
  it("version, patch note on top, cache v90", () => {
    expect(Number(GAME_VERSION)).toBeGreaterThanOrEqual(1.53);
    expect(PATCH_NOTES.some((n) => n.version === "1.53")).toBe(true);
    expect(PATCH_NOTES.find((n) => n.version === "1.53")!.notes.join(" ")).toMatch(/joystick/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(90|9\d)))/);
  });
});

describe("v1.53 joystick never sticks", () => {
  it("baseline: a normal drag moves and the pointerup stops it", async () => {
    const { input, surface, press, drag } = await setup();
    press(1, 100);
    drag(1, 160);
    expect(held(input)).toBe(true);
    surface.fire("pointerup", { pointerId: 1, clientX: 160, clientY: 200, preventDefault() {} });
    expect(held(input)).toBe(false);
    expect(input.joyId).toBeNull();
  });
  it("lost pointer capture without a pointerup lets go", async () => {
    const { input, surface, press, drag } = await setup();
    press(1, 100);
    drag(1, 160);
    expect(held(input)).toBe(true);
    surface.fire("lostpointercapture", { pointerId: 1 });
    expect(held(input)).toBe(false);
  });
  it("a different pointer losing capture does not drop the joystick", async () => {
    const { input, surface, press, drag } = await setup();
    press(1, 100);
    drag(1, 160);
    surface.fire("lostpointercapture", { pointerId: 9 });
    expect(held(input)).toBe(true);
  });
  it("the last touch ending with no pointerup lets go", async () => {
    const { input, win, press, drag } = await setup();
    press(1, 100);
    drag(1, 160);
    win.fire("touchend", { touches: { length: 1 } });
    expect(held(input)).toBe(true); // another finger is still down
    win.fire("touchend", { touches: { length: 0 } });
    expect(held(input)).toBe(false);
  });
  it("touchcancel with no touches left lets go", async () => {
    const { input, win, press, drag } = await setup();
    press(1, 100);
    drag(1, 160);
    win.fire("touchcancel", { touches: { length: 0 } });
    expect(held(input)).toBe(false);
  });
  it("a mouse drag is not dropped by a touch event", async () => {
    const { input, win, press, drag } = await setup();
    press(1, 100, "mouse");
    drag(1, 160);
    win.fire("touchend", { touches: { length: 0 } });
    expect(held(input)).toBe(true);
  });
  it("page hidden, window blur and pagehide let go and clear held buttons", async () => {
    for (const how of ["visibility", "blur", "pagehide"]) {
      const { input, win, doc, press, drag } = await setup();
      press(1, 100);
      drag(1, 160);
      input.attack = true;
      input.skills[1] = true;
      if (how === "visibility") {
        doc.hidden = true;
        doc.fire("visibilitychange");
      } else win.fire(how);
      expect(held(input), how).toBe(false);
      expect(input.attack, how).toBe(false);
      expect(input.skills, how).toEqual([false, false, false]);
    }
  });
  it("after letting go, a new touch takes the joystick again", async () => {
    const { input, surface, press, drag } = await setup();
    press(1, 100);
    surface.fire("lostpointercapture", { pointerId: 1 });
    press(2, 120);
    drag(2, 180);
    expect(input.joyId).toBe(2);
    expect(held(input)).toBe(true);
  });
});
