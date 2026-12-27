import type { Action } from '../core/input';

export const seat = { playerLabel: 'P1 GOLD / PHONE', playerColor: '#ffd23f' };

export const wheel = {
  ...seat,
  kind: 'gamepad',
  title: 'Demolition Derby',
  modes: ['wheel'],
  faceLabels: { 'face.south': 'E-BRAKE', 'face.east': 'REAR', 'face.west': 'RESET', 'face.north': 'CAMERA' },
  instruments: { lcd: [seat.playerLabel, 'BRAKE > REVERSE', 'START = PAUSE'] },
};

export interface Pad {
  axes: number[];
  buttons: number[];
}

export function validPad(input: Pad) {
  const { axes, buttons } = input ?? {};
  return Array.isArray(axes) && Number.isFinite(axes[0]) && Math.abs(axes[0]) <= 1
    && Array.isArray(buttons) && buttons.length === 16
    && buttons.every((v) => Number.isFinite(v) && v >= 0 && v <= 1);
}

export class WheelInput {
  pressed = new Set<Action>();
  drive = { throttle: 0, brake: 0, steer: 0, handbrake: false, horn: false };
  lookBack = false;
  private last: number[] = [];

  read({ axes, buttons }: Pad, recovered = false) {
    const down = (i: number) => buttons[i] > 0.5;
    // A recovered hold restores driving after a safety release without a new button press.
    const edge = (i: number) => !recovered && down(i) && !(this.last[i] > 0.5);
    if (edge(9)) this.pressed.add('pause');
    if (edge(3)) this.pressed.add('camera');
    if (edge(2)) this.pressed.add('reset');
    if (edge(8)) this.pressed.add('mute');
    this.last = buttons;
    this.lookBack = down(1);
    // Wheel X is right-positive. The car steers left-positive and handles reverse itself.
    this.drive = {
      throttle: buttons[7], brake: buttons[6], steer: -axes[0],
      handbrake: down(0) || down(5), horn: down(4),
    };
  }
}
