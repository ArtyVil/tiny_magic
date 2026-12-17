import { hearRound } from './duel';
import { interrupt } from './combat';
import { combine, place } from './effects';
import { struck } from './golem';
import type { GolemSnapshot, Message } from './messages';
import type { World } from './world';

/** Beyond this gap the other wizard jumps to where it was reported, instead of gliding there. */
const SNAP = 4;

/** What this computer tells the other about its own wizard. */
export function stateOf(w: World): Extract<Message, { t: 'me' }> {
  const p = w.player;
  return {
    t: 'me', x: p.x, z: p.z, aim: p.aim, hp: p.hp, downed: p.downed, dodging: p.dodge.left > 0,
    staff: w.staff.map(s => s.kind), casting: p.casting, away: p.away, slowed: p.slowLeft > 0,
  };
}

/** Applies a message from the other computer. Once the game has ended, only where the friend's wizard stands still changes. */
export function receive(w: World, m: Message): void {
  const ended = w.phase === 'won' || w.phase === 'lost';
  if (m.t === 'me') return seeOther(w, m);
  if (m.t === 'over') return hearOver(w, m);
  if (ended) return;
  switch (m.t) {
    case 'start':
      w.started = true;
      break;
    case 'release':
      place(w, m.kind, m.power, m.size, m.aim, m, 'other', m.id);
      w.events.push({ type: 'other-release', kind: m.kind });
      if (!m.combined) combine(w, 'other', m.kind, m.power, m.aim);
      break;
    case 'deflect': {
      const f = w.effects.find(e => e.id === m.id && e.owner === 'me');
      if (f) Object.assign(f, { owner: 'other', angle: m.angle, landed: false });
      break;
    }
    case 'fell':
      if (w.duel) w.duel.otherFell = true;
      break;
    case 'round':
      hearRound(w, m);
      break;
    case 'golem':
      seeGolem(w, m.g);
      break;
    case 'strike':
      struck(w, m);
      break;
    case 'interrupt': {
      const g = w.golem;
      if (g && g.attackId === m.attackId && (g.state === 'warn' || g.state === 'attack')) interrupt(w);
      break;
    }
    case 'found':
      if (!w.stats.found.includes(m.mix)) w.stats.found.push(m.mix);
      w.events.push({ type: 'found', mix: m.mix });
      break;
  }
}

/** The fight is over: the host says how, and each side learns the other's casts for the result screen. */
function hearOver(w: World, m: Extract<Message, { t: 'over' }>) {
  w.otherStats = { casts: m.casts, qualitySum: m.qualitySum };
  if (w.duel || w.phase === 'won' || w.phase === 'lost') return; // a duel's result comes with its last round
  w.phase = m.won ? 'won' : 'lost';
  w.events.push({ type: w.phase });
  w.outbox.push({ t: 'over', won: m.won, casts: w.stats.casts, qualitySum: w.stats.qualitySum });
}

/** The guest's copy of the golem takes the host's report. Its position glides; a charge it is running keeps its own. */
function seeGolem(w: World, s: GolemSnapshot) {
  const g = w.golem;
  if (!g) return;
  const target = s.target === null ? null : (s.target === 'host') === !!w.online?.host ? 'me' as const : 'other' as const;
  const { x, z, attackId, ...rest } = s;
  g.reported = { x, z };
  if (g.charging) return;
  if (Math.hypot(x - g.x, z - g.z) > SNAP) Object.assign(g, { x, z });
  Object.assign(g, { ...rest, target, attackId });
}

function seeOther(w: World, m: Extract<Message, { t: 'me' }>) {
  const o = w.other;
  if (!o) return;
  w.otherAt = { x: m.x, z: m.z };
  if (Math.hypot(m.x - o.x, m.z - o.z) > SNAP) Object.assign(o, { x: m.x, z: m.z });
  Object.assign(o, { aim: m.aim, hp: m.hp, downed: m.downed, casting: m.casting, away: m.away, slowLeft: m.slowed ? 1 : 0 });
  o.dodge.left = m.dodging ? 0.1 : 0;
  w.otherStaff = m.staff;
}

/** Glides the other wizard towards where it was last reported. */
export function stepOther(w: World, dt: number): void {
  const o = w.other, at = w.otherAt;
  if (!o || !at) return;
  const k = 1 - Math.exp(-12 * dt);
  o.x += (at.x - o.x) * k;
  o.z += (at.z - o.z) * k;
}
