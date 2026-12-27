import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';

const load = async (path) => (await runnerImport(path, { configFile: false })).module;
const { Input, emptyInput } = await load('./src/core/input.ts');
const { WheelInput, validPad } = await load('./src/phone/controls.ts');
const { menu } = await load('./src/phone/views.ts');

const pad = (x = 0, buttons = {}) => ({ axes: [x, 0, 0, 0], buttons: Object.assign(Array(16).fill(0), buttons) });

test('Wheel drives P1 alongside the keyboard, then releases independently', () => {
  const target = new EventTarget();
  const input = new Input(target);
  input.phone = new WheelInput();
  input.phone.read(pad(0.4, { 0: 1, 1: 1, 7: 0.8 }));
  assert.deepEqual(input.driver(0.02), { ...emptyInput(), steer: -0.4, throttle: 0.8, handbrake: true });
  assert.equal(input.lookBack, true);
  input.phone.read(pad(-1, { 6: 0.75 }));
  assert.deepEqual(input.driver(0.02), { ...emptyInput(), steer: 1, brake: 0.75 });
  target.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyH' }));
  input.phone = undefined;
  assert.deepEqual(input.driver(0.02), { ...emptyInput(), horn: true });
  assert.equal(input.lookBack, false);
});

test('Short taps survive polling, holds do not repeat and invalid samples are refused', () => {
  const p = new WheelInput();
  const held = pad(0, { 2: 1, 3: 1, 9: 1 });
  p.read(held);
  assert.deepEqual(p.pressed, new Set(['reset', 'camera', 'pause']));
  p.pressed.clear();
  p.read(held);
  assert.equal(p.pressed.size, 0);
  p.read(pad());
  p.read(held);
  p.read(pad());
  assert.ok(p.pressed.has('pause'));
  assert.ok(validPad(held));
  for (const invalid of [null, {}, pad(NaN), pad(-2), pad(0, { 7: 2 }), pad(0, { 6: -1 })]) {
    assert.equal(validPad(invalid), false);
  }
});

test('Recovered holds restore driving without replaying button presses', () => {
  const p = new WheelInput();
  const held = pad(0.5, { 2: 1, 3: 1, 7: 0.8, 8: 1, 9: 1 });
  p.read(held);
  p.pressed.clear();
  p.read(pad()); // safety release
  assert.ok(p.drive.steer === 0 && p.drive.throttle === 0);
  p.read(held, true);
  assert.deepEqual(p.drive, { ...emptyInput(), steer: -0.5, throttle: 0.8 });
  p.read(held);
  assert.equal(p.pressed.size, 0);
  p.read(pad());
  p.read(held);
  assert.deepEqual(p.pressed, new Set(['reset', 'camera', 'mute', 'pause']));
});

test('Garage keys follow the selected event and results reuse the game actions', () => {
  let started = 0;
  const confirm = () => started++;
  const garage = { event: 'race', laps: 3, carIndex: 1, opponents: 1, difficulty: 0 };
  const screens = { garage, livery: () => ({ color: '#ffffff' }), menuOptions: [{ label: 'RACE AGAIN', action: confirm }] };
  const keys = () => menu('garage', screens, confirm, '1').keys;
  assert.ok(keys().some((k) => k.label === '3 laps'));
  for (garage.event of ['derby', 'total']) {
    assert.ok(keys().every((k) => !k.label.includes('laps')));
    keys().at(-1).action();
  }
  menu('results', screens, confirm, '2').keys[0].action();
  assert.equal(started, 3);
});
