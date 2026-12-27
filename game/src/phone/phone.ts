import type { Input } from '../core/input';
import type { Screens } from '../ui/screens';
import { validPad, WheelInput, wheel, type Pad } from './controls';
import { Panel } from './panel';
import { menu, type Screen } from './views';

// The small part of relay-host used here. Normal builds need no SDK installation or types.
interface Room {
  players: Map<string, { id: string; name: string; connected: boolean }>;
  expires: string;
  qrSVG: string;
  joinCode: string | null;
  session: { reconnect: boolean; on(type: string, fn: () => void): () => void };
  on(type: 'input', fn: (e: { playerId: string; input: Pad; recovered?: boolean }) => void): () => void;
  on(type: 'event', fn: (e: { playerId: string; event: string; payload: { id?: string; index?: number } }) => void): () => void;
  on(type: 'reconnect' | 'leave' | 'disconnect' | 'removed' | 'join', fn: (e: { playerId: string }) => void): () => void;
  on(type: 'error', fn: (e: { code?: string }) => void): () => void;
  view(id: string, view: object): void;
  rumble(id: string, options: object): boolean;
  remove(id: string): void;
  close(): void;
}

export class Phone {
  private panel: Panel;
  private pending?: AbortController;
  private room?: Room;
  private player?: string;
  private off: (() => void)[] = [];
  private version = 0;
  private shown = '';
  private keys: readonly { action: () => void }[] = [];
  private controls?: WheelInput;
  private expires = Infinity;
  private lastHit = -Infinity;
  private input: Input;
  private screens: Screens;
  private screen: () => Screen;
  private pause: () => void;

  constructor(input: Input, screens: Screens, screen: () => Screen, pause: () => void) {
    this.input = input;
    this.screens = screens;
    this.screen = screen;
    this.pause = pause;
    this.panel = new Panel(() => void this.connect(), () => this.stop(), pause);
    window.addEventListener('pagehide', () => {
      this.stop();
      this.panel.dialog.close();
    });
  }

  private async connect() {
    this.stop();
    const request = new AbortController();
    this.pending = request;
    this.panel.show('opening');
    try {
      const url = new URL(import.meta.env.BASE_URL + 'controller-plus/src/relay-host.mjs', location.href);
      const { createRoom } = await import(/* @vite-ignore */ url.href);
      if (request.signal.aborted) return;
      const room: Room = await createRoom({
        game: { id: 'demolition-derby', name: 'Demolition Derby' },
        signal: request.signal,
        relay: 'https://controller.plus', maxPlayers: 1, localControllers: false, peer: false,
        inputFilter: ({ input }: { input: Pad }) => validPad(input),
        fetchImpl: (url: string, init: RequestInit) => fetch(url, {
          ...init,
          referrerPolicy: 'no-referrer', credentials: 'omit', redirect: 'error',
        }),
      });
      if (request.signal.aborted) return room.close();
      this.pending = undefined;
      this.room = room;
      this.expires = Date.parse(room.expires);
      this.listen(room);
    } catch {
      if (!request.signal.aborted) this.stop(true);
    }
  }

  private listen(room: Room) {
    const roster = () => {
      if (room !== this.room) return;
      const p = this.player ? room.players.get(this.player) : room.players.values().next().value;
      if (!p) {
        if (this.player) this.stop();
        else if (!room.qrSVG && !room.joinCode) this.stop(true);
        else if (this.panel.status !== 'invite') this.panel.show('invite', '', room);
        return;
      }
      this.player = p.id;
      if (!p.connected) return this.release('away');
      if (this.panel.status !== 'paired') {
        this.panel.show('paired', p.name);
        this.update();
      }
    };
    const away = ({ playerId }: { playerId: string }) => {
      if (playerId === this.player) this.release('away');
    };
    this.off = [
      room.session.on('state', roster),
      room.session.on('disconnected', () => room.session.reconnect ? this.release('offline') : this.stop(true)),
      room.on('join', roster),
      room.on('reconnect', away),
      room.on('disconnect', away),
      room.on('leave', away),
      room.on('removed', ({ playerId }) => { if (playerId === this.player) this.stop(); }),
      room.on('error', ({ code }) => { if (code) this.stop(true); }),
      room.on('input', ({ playerId, input, recovered }) => {
        if (playerId === this.player && !this.panel.dialog.open && this.screen() === 'run') this.controls?.read(input, recovered);
      }),
      room.on('event', ({ playerId, event, payload }) => {
        if (playerId !== this.player || this.panel.status !== 'paired') return;
        if (event === 'controller-leave') {
          room.remove(playerId);
          this.stop();
        } else if (!this.panel.dialog.open && event === 'derby-menu' && payload?.id === String(this.version)
          && Number.isInteger(payload.index) && this.shown === this.current()) {
          this.keys[payload.index!]?.action();
          this.update();
        }
      }),
    ];
    roster();
  }

  private release(status: 'away' | 'offline' | 'idle' | 'failed') {
    if (this.panel.status === 'paired') this.pause();
    this.input.phone = this.controls = undefined;
    this.keys = [];
    this.shown = '';
    this.panel.show(status);
  }

  private stop(failed = false) {
    this.pending?.abort();
    this.pending = undefined;
    for (const off of this.off.splice(0)) off();
    const room = this.room;
    this.room = undefined;
    this.player = undefined;
    this.release(failed ? 'failed' : 'idle');
    room?.close();
  }

  private current() {
    const screen = this.screen();
    if (screen !== 'garage') return screen;
    const g = this.screens.garage;
    return [g.event, g.carIndex, this.screens.livery().color, g.laps, g.opponents, g.difficulty].join('/');
  }

  update() {
    const room = this.room;
    if (!room) return;
    if (Date.now() >= this.expires) return this.stop(true);
    if (!this.player || this.panel.status !== 'paired') return;
    const current = this.current();
    if (this.shown === current) return;
    // Keep garage keys alive across taps, but retire them when the laps key appears or goes away.
    if (this.shown.split('/')[0] !== current.split('/')[0]) this.version++;
    this.shown = current;
    this.keys = [];
    const controls = new WheelInput();
    this.input.phone = this.controls = controls;
    try {
      if (current === 'run') room.view(this.player, wheel);
      else {
        const confirm = () => controls.pressed.add('confirm');
        const { keys, view } = menu(this.screen(), this.screens, confirm, String(this.version));
        this.keys = keys;
        room.view(this.player, view);
      }
    } catch {
      this.stop(true);
    }
  }

  impact(strength: number) {
    const now = performance.now();
    if (!this.player || this.panel.status !== 'paired' || now - this.lastHit < 180) return;
    this.lastHit = now;
    const low = Math.min(1, strength);
    this.room?.rumble(this.player, { low, high: low * 0.6, durationMs: 90 });
  }
}
