import { PLAYER_HEALTH, startOf, type World } from './world';

/** Seconds of countdown before each round, the longest a round lasts, and the pause between rounds. */
export const COUNTDOWN = 3, ROUND_SECONDS = 120, BETWEEN = 3;
/** Rounds needed to win the duel: best of three. */
export const TO_WIN = 2;

export type DuelState = 'waiting' | 'countdown' | 'fight' | 'between' | 'over';
export interface Duel { round: number; wins: { me: number; other: number }; state: DuelState; left: number; /** The guest reported having no health left. */ otherFell: boolean }

export const newDuel = (): Duel => ({ round: 1, wins: { me: 0, other: 0 }, state: 'waiting', left: 0, otherFell: false });

/** Whether wizards may move and cast. */
/** Spells and moves count: the game has started, and in a duel a round is on. */
export const fighting = (w: World) => w.started && (!w.duel || w.duel.state === 'fight');

/** Runs the rounds. The host decides them and tells the guest. The guest only counts down. */
export function stepDuel(w: World, dt: number): void {
  const d = w.duel;
  if (!d) return;
  d.left = Math.max(0, d.left - dt);
  if (!w.online?.host) return;
  switch (d.state) {
    case 'waiting':
      if (w.started) begin(w, 'countdown');
      break;
    case 'countdown':
      if (d.left <= 0) begin(w, 'fight');
      break;
    case 'fight': {
      const mine = w.player.hp, theirs = w.other?.hp ?? 0;
      if (mine <= 0) endRound(w, 'other');
      else if (d.otherFell) endRound(w, 'me');
      else if (d.left <= 0) endRound(w, mine > theirs ? 'me' : theirs > mine ? 'other' : null);
      break;
    }
    case 'between':
      if (d.left <= 0) begin(w, 'countdown');
      break;
  }
}

function endRound(w: World, winner: 'me' | 'other' | null) {
  const d = w.duel!;
  if (winner) d.wins[winner]++;
  if (d.wins[winner ?? 'me'] >= TO_WIN) {
    begin(w, 'over');
    return;
  }
  if (winner) d.round++;
  begin(w, 'between');
}

function begin(w: World, state: DuelState) {
  const d = w.duel!;
  d.state = state;
  d.left = state === 'countdown' ? COUNTDOWN : state === 'fight' ? ROUND_SECONDS : state === 'between' ? BETWEEN : 0;
  enter(w);
  w.outbox.push({ t: 'round', round: d.round, hostWins: d.wins.me, guestWins: d.wins.other, state: state as Exclude<DuelState, 'waiting'>, left: d.left });
}

/** What happens on both computers as a state begins. */
function enter(w: World) {
  const d = w.duel!;
  w.events.push({ type: 'round', state: d.state, round: d.round });
  if (d.state === 'countdown') resetRound(w);
  if (d.state === 'over') {
    w.phase = d.wins.me > d.wins.other ? 'won' : 'lost';
    w.events.push({ type: w.phase });
    w.outbox.push({ t: 'over', won: w.phase === 'won', casts: w.stats.casts, qualitySum: w.stats.qualitySum });
  }
}

/** Fresh health and places, empty staffs, no spells in the air. */
function resetRound(w: World) {
  const start = startOf(w.online);
  Object.assign(w.player, { ...start, hp: PLAYER_HEALTH, castPause: 0, downed: false, slowLeft: 0, holdLeft: 0, burnLeft: 0 });
  w.player.dodge = { x: 0, z: 0, left: 0 };
  w.staff = [];
  w.effects = [];
  w.duel!.otherFell = false;
}

/** The guest takes the round as the host reports it. */
export function hearRound(w: World, m: { round: number; hostWins: number; guestWins: number; state: Exclude<DuelState, 'waiting'>; left: number }): void {
  const d = w.duel;
  if (!d) return;
  const changed = d.state !== m.state || d.round !== m.round;
  Object.assign(d, { round: m.round, wins: { me: m.guestWins, other: m.hostWins }, state: m.state, left: m.left });
  if (changed) enter(w);
}
