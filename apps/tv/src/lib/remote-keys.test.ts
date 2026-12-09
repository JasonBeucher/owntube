import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createLongPressGuard,
  createRemoteKeyReader,
  HELD_KEY_REPEAT_MS,
} from "./remote-keys.ts";

const DOWN = 0;
const UP = 1;

test("a short press is one key, from its key-up", () => {
  const keys: string[] = [];
  const reader = createRemoteKeyReader({ onKey: (key) => keys.push(key) });
  reader.read({ eventType: "focus", eventKeyAction: -1 });
  reader.read({ eventType: "right", eventKeyAction: UP });
  assert.deepEqual(keys, ["right"]);
});

test("a held arrow repeats until its long key-up", (context) => {
  context.mock.timers.enable({ apis: ["setInterval", "Date"] });
  const keys: string[] = [];
  const released: string[] = [];
  const reader = createRemoteKeyReader({
    onKey: (key) => keys.push(key),
    onRelease: (key) => released.push(key),
  });
  reader.read({ eventType: "longRight", eventKeyAction: DOWN });
  context.mock.timers.tick(HELD_KEY_REPEAT_MS * 3);
  reader.read({ eventType: "longRight", eventKeyAction: UP });
  context.mock.timers.tick(HELD_KEY_REPEAT_MS * 3);
  assert.deepEqual(keys, ["longRight", "longRight", "longRight", "longRight"]);
  assert.deepEqual(released, ["longRight"]);
});

test("a held OK is reported once and released, never repeated", (context) => {
  context.mock.timers.enable({ apis: ["setInterval", "Date"] });
  const keys: string[] = [];
  const released: string[] = [];
  const reader = createRemoteKeyReader({
    onKey: (key) => keys.push(key),
    onRelease: (key) => released.push(key),
  });
  reader.read({ eventType: "longSelect", eventKeyAction: DOWN });
  context.mock.timers.tick(HELD_KEY_REPEAT_MS * 3);
  reader.read({ eventType: "longSelect", eventKeyAction: UP });
  assert.deepEqual(keys, ["longSelect"]);
  assert.deepEqual(released, ["longSelect"]);
});

test("a repeat whose key-up never arrives stops on its own", (context) => {
  context.mock.timers.enable({ apis: ["setInterval", "Date"] });
  let count = 0;
  const reader = createRemoteKeyReader({ onKey: () => count++ });
  reader.read({ eventType: "longLeft", eventKeyAction: DOWN });
  context.mock.timers.tick(60_000);
  const settled = count;
  context.mock.timers.tick(10_000);
  assert.equal(count, settled);
  assert.ok(settled < 60_000 / HELD_KEY_REPEAT_MS);
});

test("the click after a long press is swallowed, on the card or the menu row", (context) => {
  let now = 1_000;
  context.mock.method(Date, "now", () => now);
  const guard = createLongPressGuard();
  let opened = 0;
  const openMenu = () => opened++;
  guard.setTarget(openMenu);
  guard.trigger();
  assert.equal(opened, 1);
  now += 900;
  assert.equal(guard.swallowsPress(), true, "still held");
  guard.release();
  now += 30;
  assert.equal(guard.swallowsPress(), true, "the release click");
  assert.equal(guard.swallowsPress(), false, "the next real press");
});

test("without a long press, presses go through", (context) => {
  let now = 1_000;
  context.mock.method(Date, "now", () => now);
  const guard = createLongPressGuard();
  guard.trigger();
  guard.release();
  assert.equal(guard.swallowsPress(), false);
  const target = () => undefined;
  guard.setTarget(target);
  guard.trigger();
  guard.release();
  now += 1_000;
  assert.equal(guard.swallowsPress(), false, "release window expired");
  guard.clearTarget(target);
  guard.trigger();
  assert.equal(guard.swallowsPress(), false, "no target, nothing held");
});

test("a long press whose key-up is lost stops swallowing", (context) => {
  let now = 1_000;
  context.mock.method(Date, "now", () => now);
  const guard = createLongPressGuard();
  guard.setTarget(() => undefined);
  guard.trigger();
  now += 60_000;
  assert.equal(guard.swallowsPress(), false);
});
