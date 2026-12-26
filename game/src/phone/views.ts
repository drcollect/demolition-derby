import { CAR_SPECS } from '../car/specs';
import { DIFFICULTIES } from '../ai/driver';
import { EVENTS, type Screens } from '../ui/screens';
import { seat } from './controls';

export type Screen = 'loading' | 'title' | 'garage' | 'intro' | 'run' | 'wrecked' | 'over' | 'pause' | 'results';
type Key = { label: string; action: () => void; color?: string };

/** Only the keys on the current surface can invoke a menu action. */
export function menu(screen: Screen, screens: Screens, confirm: () => void, id: string) {
  let text = 'Demolition Derby';
  let keys: readonly Key[] = [];
  let columns = 1;
  if (screen === 'title') {
    keys = [{ label: 'Pick your ride', action: confirm }];
  } else if (screen === 'garage') {
    const g = screens.garage;
    const event = EVENTS.find((e) => e.id === g.event)!;
    text = CAR_SPECS[g.carIndex].name + ' / ' + event.label;
    columns = 4;
    keys = [
      { label: 'Prev car', action: () => screens.cycleCar(-1) },
      { label: 'Next car', action: () => screens.cycleCar(1) },
      { label: 'Paint', action: () => screens.cyclePaint(1), color: screens.livery().color },
      { label: 'Next event', action: () => screens.cycleSetup('event') },
      { label: g.opponents === 1 ? '1 rival' : g.opponents + ' rivals', action: () => screens.cycleSetup('opponents') },
      { label: DIFFICULTIES[g.difficulty].name, action: () => screens.cycleSetup('difficulty') },
      ...(g.event === 'race' ? [{ label: g.laps + ' laps', action: () => screens.cycleSetup('laps') }] : []),
      { label: g.event === 'race' ? 'Race' : 'Enter Bowl', action: confirm },
    ];
  } else if (screen === 'intro' || screen === 'wrecked') {
    text = screen === 'intro' ? 'Ready to drive?' : 'Wrecked';
    keys = [{ label: screen === 'intro' ? 'Skip intro' : 'Results', action: confirm }];
  } else if (screen === 'over') {
    text = 'Finish';
  } else if (screen === 'pause' || screen === 'results') {
    text = screen === 'pause' ? 'Paused' : 'Results';
    keys = screens.menuOptions;
    columns = keys.length;
  }
  const lcd = { type: 'lcd', title: seat.playerLabel, text, size: 142 };
  const primary = screen === 'garage' ? keys.length - 1 : 0;
  const tray = {
    type: 'keys', shape: 'tile', columns,
    keys: keys.map(({ label, color }, i) => ({
      id: 'key-' + i, label, color: color ?? (i === primary ? seat.playerColor : undefined),
      event: 'derby-menu', payload: { id, index: i },
    })),
  };
  const root = { type: 'column', children: keys.length ? [lcd, tray] : [lcd] };
  return { keys, view: { ...seat, kind: 'surface', surface: { v: 1, id, root } } };
}
