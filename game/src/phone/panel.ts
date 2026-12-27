import { seat } from './controls';
import './phone.css';

export type Status = 'idle' | 'opening' | 'invite' | 'paired' | 'away' | 'offline' | 'failed';

const messages = {
  idle: 'Use your phone as the wheel for Player 1. Your keyboard and gamepad still work.',
  opening: 'Connecting to controller.plus…',
  invite: 'Scan this screen with your phone camera. Tap “Join in your browser”, then Play or Skip. Keep the code private.',
  paired: 'Turn your phone sideways. Drag the wheel and press GAS. Hold BRAKE to reverse. E-BRAKE locks the rear wheels.',
  away: 'Phone disconnected. Reopen the controller on the same phone to resume P1. The seat is held for up to five minutes.',
  offline: 'Connection lost. Reconnecting to controller.plus… Your local controls still work.',
  failed: 'Could not connect or the room ended. Check your connection and retry in a minute, or keep playing locally.',
};

export class Panel {
  button = document.createElement('button');
  dialog = document.createElement('dialog');
  status: Status = 'idle';

  constructor(connect: () => void, disconnect: () => void, pause: () => void) {
    const d = this.dialog;
    this.button.className = 'phone-btn';
    this.button.setAttribute('aria-live', 'polite');
    this.button.onclick = () => {
      this.button.blur();
      pause();
      d.showModal();
    };
    this.button.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') e.stopPropagation();
    };
    d.className = 'panel phone-panel';
    d.setAttribute('aria-labelledby', 'phone-title');
    d.innerHTML = `
      <strong></strong>
      <h2 id="phone-title"></h2>
      <p role="status"></p>
      <img alt="Scan to join as Player 1" hidden>
      <b></b>
      <small></small>
      <button class="menu-btn sel"></button>
      <button class="menu-btn"></button>`;
    d.onkeydown = (e) => e.stopPropagation();
    const [primary, secondary] = d.querySelectorAll('button');
    primary.onclick = () => this.status === 'paired' ? d.close() : connect();
    secondary.onclick = () => {
      disconnect();
      d.close();
    };
    d.oncancel = () => {
      if (this.status === 'opening' || this.status === 'invite' || this.status === 'failed') disconnect();
    };
    document.getElementById('ui')!.appendChild(this.button);
    document.body.appendChild(d);
    this.show('idle');
  }

  show(status: Status, name = '', invite?: { qrSVG: string; joinCode: string | null }) {
    this.status = status;
    const d = this.dialog;
    const paired = status === 'paired';
    const waiting = status === 'opening' || status === 'invite';
    const ready = status === 'idle' || status === 'failed';
    const title = { idle: 'Phone controls', opening: 'Connecting', invite: 'Scan to drive', paired: 'Phone paired',
      away: 'Seat reserved', offline: 'Reconnecting', failed: 'Room unavailable' }[status];
    this.button.textContent = status === 'idle' ? 'PLAY WITH PHONE' : seat.playerLabel + ' · ' + (paired ? name || 'Paired' : title);
    this.button.title = paired ? 'Phone paired · Manage or disconnect' : 'Phone controls for Player 1';
    d.querySelector('strong')!.textContent = seat.playerLabel + (name ? ' / ' + name : '');
    d.querySelector('h2')!.textContent = title;
    d.querySelector('p')!.textContent = messages[status];
    const qr = d.querySelector('img')!;
    qr.hidden = !invite?.qrSVG;
    qr.onerror = invite ? () => {
      qr.hidden = true;
      if (!invite?.joinCode) d.querySelector('p')!.textContent = 'Code unavailable. Cancel and try again.';
    } : null;
    if (invite?.qrSVG) qr.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(invite.qrSVG);
    else qr.removeAttribute('src');
    d.querySelector('b')!.textContent = invite?.joinCode ? 'ENTER CODE   ' + invite.joinCode : '';
    d.querySelector('small')!.textContent = ready
      ? 'Connect opens a room on controller.plus. Controller+ relays your nickname, inputs, phone screens and impact feedback. Its browser controller collects usage counts. Internet required. No signup or app.'
      : paired ? 'START pauses · SELECT mutes · Left paddle sounds the horn · Right paddle pulls the handbrake' : '';
    const [primary, secondary] = d.querySelectorAll('button');
    primary.hidden = !ready && !paired;
    primary.textContent = paired ? 'DONE' : status === 'failed' ? 'RETRY' : 'CONNECT';
    secondary.textContent = ready || waiting ? 'CANCEL' : 'DISCONNECT';
    if (paired && d.open) d.close();
  }
}
