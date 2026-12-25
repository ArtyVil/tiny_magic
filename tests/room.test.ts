import { expect, test } from 'vitest';
import { newCode, readCode, readName, readScore, type State, type ToClient, type ToServer } from '../src/online/messages';
import { Room } from '../src/online/room';
import { SPELLS } from '../src/spells';
import { NEUTRAL, kitOf, loadout, tune, type Build } from '../src/game/loadout';
import { SPECIAL, readTuning } from '../src/game/specials';

const SCORE = { kind: 'judged', spell: 'fire', quality: 1, mix: null, great: false, hits: [], swapped: [] } as const;
/** Someone's connection to a room. */
function connect(room: Room, hello: Partial<Extract<ToServer, { t: 'hello' }>> | null = {}) {
  const got: ToClient[] = [];
  const line = { closed: false, send: (text: string) => { got.push(JSON.parse(text)); }, close() { line.closed = true; } };
  const say = (m: ToServer) => room.receive(line, JSON.stringify(m));
  const last = <T extends ToClient['t']>(t: T) => got.filter(m => m.t === t).at(-1) as Extract<ToClient, { t: T }> | undefined;
  room.open(line);
  if (hello) say({ t: 'hello', name: 'Ada', ...hello });
  return { got, line, say, last, raw: (text: string) => room.receive(line, text), drop: () => room.closed(line), get state() { return last('state') as State; }, get id() { return last('you')!.id; } };
}
type Friend = ReturnType<typeof connect>;
/** Lets time pass, with everyone's computer still answering. */
function pass(room: Room, seconds: number, ...here: Friend[]) {
  for (let t = 0; t < seconds - 1e-9; t += 0.05) {
    if (Math.round(t / 0.05) % 20 === 0) for (const f of here) if (!f.line.closed) f.say({ t: 'ping' });
    room.tick(0.05);
  }
}
function fight(n = 2) {
  const room = new Room('BCDF', () => 0.5), all = Array.from({ length: n }, () => connect(room));
  for (const f of all) f.say({ t: 'ready', on: true });
  pass(room, 3.1, ...all);
  return { room, all, a: all[0], b: all[1] };
}
const me = (f: Friend) => f.state.w.players.find(p => p.id === f.id)!;

test('friends join the same practice arena, with names, colours and a code', () => {
  const room = new Room('BCDF'), a = connect(room, { name: 'Ada' }), b = connect(room, { name: 'Grace' });
  pass(room, 0.05);
  expect(a.last('you')).toMatchObject({ code: 'BCDF' });
  expect(a.id).not.toBe(b.id);
  expect(a.state.w).toMatchObject({ phase: 'practice', players: [{ name: 'Ada', slot: 0 }, { name: 'Grace', slot: 1 }] });
  expect(a.state.w.golem!.dummy).toBe(true);
});

test('a fifth wizard is turned away, and nobody can join a fight that has started', () => {
  const { room, all } = fight(4);
  const late = connect(room);
  expect(late.last('no')).toEqual({ t: 'no', why: 'started' });
  expect(late.line.closed).toBe(true);
  const lobby = new Room('BCDF');
  for (let i = 0; i < 4; i++) connect(lobby);
  expect(connect(lobby).last('no')).toEqual({ t: 'no', why: 'full' });
  expect(all[0].state.w.players).toHaveLength(4);
});

test('the fight starts 3 seconds after everyone is ready, and needs two', () => {
  const room = new Room('BCDF'), a = connect(room);
  a.say({ t: 'ready', on: true });
  pass(room, 4, a);
  expect(a.state).toMatchObject({ starting: null, w: { phase: 'practice' } });
  const b = connect(room);
  pass(room, 4, a, b);
  expect(a.state).toMatchObject({ starting: null, ready: [a.id] });
  b.say({ t: 'ready', on: true });
  pass(room, 2, a, b);
  expect(a.state.starting).toBeCloseTo(1, 0);
  const { round } = a.state;
  pass(room, 1.1, a, b);
  expect(a.state).toMatchObject({ starting: null, w: { phase: 'fight' } });
  expect(a.state.round).toBe(round + 1);
});

test('taking ready back, or someone new arriving, stops the countdown', () => {
  const room = new Room('BCDF'), a = connect(room), b = connect(room);
  for (const f of [a, b]) f.say({ t: 'ready', on: true });
  pass(room, 1, a, b);
  b.say({ t: 'ready', on: false });
  pass(room, 3, a, b);
  expect(a.state).toMatchObject({ starting: null, w: { phase: 'practice' } });
  b.say({ t: 'ready', on: true });
  pass(room, 1, a, b);
  const c = connect(room);
  pass(room, 3, a, b, c);
  expect(a.state.w.phase).toBe('practice');
});

test('a wizard moves where their computer says, but no faster than is possible', () => {
  const { room, a, b } = fight(), from = me(a).x;
  pass(room, 0.2, a, b);
  a.say({ t: 'move', x: from + 1, z: 7, aim: 0.5 });
  pass(room, 0.05);
  expect(me(a)).toMatchObject({ x: from + 1, z: 7, aim: 0.5 });
  expect(a.last('put')).toBeUndefined();
  a.say({ t: 'move', x: from, z: -13, aim: 0 });
  pass(room, 0.05);
  expect(me(a).z).toBeGreaterThan(-5);
  expect(a.last('put')!.z).toBeCloseTo(me(a).z, 2);
});

test('casting gives the caster their result and puts the spell on their staff', () => {
  const { room, a, b } = fight();
  a.say({ t: 'cast', score: { ...SCORE, hits: [], swapped: [] } });
  pass(room, 0.05);
  expect(a.last('cast')!.result).toMatchObject({ outcome: 'work', kind: 'fire' });
  expect(b.last('cast')).toBeUndefined();
  expect(me(a).staff.map(s => s.kind)).toEqual(['fire']);
  expect(b.state.events).toContainEqual({ type: 'cast', who: a.id, outcome: 'work', kind: 'fire' });
  a.say({ t: 'move', x: me(a).x, z: 7, aim: 0, release: true });
  pass(room, 0.05);
  expect(b.state.w.effects).toMatchObject([{ kind: 'fire', by: a.id }]);
  pass(room, 0.05);
  expect(me(a).castPause).toBeGreaterThan(2); // the click counted once
});

test('dodging can’t be repeated faster than a real dodge', () => {
  const { room, a } = fight();
  const dodge = () => { a.say({ t: 'move', x: me(a).x, z: 7, aim: 0, dodge: true }); pass(room, 0.05); return me(a).dodge.left; };
  expect(dodge()).toBeGreaterThan(0);
  pass(room, 0.3);
  expect(dodge()).toBe(0);
  pass(room, 1);
  expect(dodge()).toBeGreaterThan(0);
});

test('a tailwind lets a wizard run faster online, and one without it is pulled back', () => {
  const run = (windy: boolean) => {
    const { room, a, b } = fight();
    pass(room, 1.4, a, b);
    if (windy) {
      a.say({ t: 'cast', score: { ...SCORE, spell: 'tailwind', hits: [], swapped: [] } });
      pass(room, 0.05);
      a.say({ t: 'move', x: 0, z: 7, aim: 0, release: true });
      pass(room, 0.05);
      expect(b.state.w.effects.some(e => e.kind === 'tailwind' && e.by === a.id)).toBe(true);
    }
    let x = me(a).x, way = 1;
    for (let t = 0; t < 6; t += 0.05) { // back and forth, as fast as a tailwind allows
      if (Math.abs(x + way * 0.42) > 6) way = -way;
      x += way * 0.42;
      a.say({ t: 'move', x, z: 7, aim: 0 });
      pass(room, 0.05, b);
    }
    return a.last('put');
  };
  expect(run(true)).toBeUndefined();
  expect(run(false)).toBeDefined();
});

test('every spell can be cast and released online', () => {
  for (const { id } of SPELLS) {
    const { room, a, b } = fight();
    a.say({ t: 'cast', score: { ...SCORE, spell: id, hits: [], swapped: [] } });
    pass(room, 0.05);
    a.say({ t: 'move', x: me(a).x, z: 7, aim: 0, release: true });
    pass(room, 0.05);
    expect(b.state.events.some(e => e.type === 'release' && e.kind === id) || b.state.w.effects.some(e => e.kind === id), id).toBe(true);
    expect(() => pass(room, 3, a, b)).not.toThrow();
  }
});

test.each([
  'not json', '[]', 'null', '{}', '{"t":"move"}', '{"t":"move","x":null,"z":1,"aim":0}', '{"t":"move","x":1e999,"z":1,"aim":0}',
  '{"t":"cast"}', '{"t":"cast","score":{"kind":"judged","spell":"fire","quality":9,"mix":null}}', '{"t":"hello","name":{"a":1}}', `{"t":"hello","name":"${'x'.repeat(5000)}"}`,
])('a broken message changes nothing: %s', text => {
  const { room, a, b } = fight(), before = JSON.stringify(me(a));
  a.raw(text.slice(0, 6000));
  expect(() => pass(room, 0.05)).not.toThrow();
  expect(JSON.stringify(me(a))).toBe(before);
  expect(b.state.w.players).toHaveLength(2);
});

test('someone who drops out keeps their place for 30 seconds and can take it back', () => {
  const { room, a, b } = fight(), { key, id } = b.last('you')!;
  b.drop();
  pass(room, 20, a);
  expect(a.state.w.players.map(p => p.away)).toEqual([false, true]);
  const back = connect(room, { key });
  pass(room, 0.05);
  expect(back.id).toBe(id);
  expect(a.state.w.players.map(p => p.away)).toEqual([false, false]);
});

test('after 30 seconds their place is gone, and the golem shrinks', () => {
  const { room, a, b } = fight(), { key } = b.last('you')!, before = a.state.w.golem!.maxHp;
  b.drop();
  pass(room, 30.2, a);
  expect(a.state.w.players).toHaveLength(1);
  expect(a.state.w.golem!.maxHp).toBeLessThan(before);
  expect(connect(room, { key }).last('no')).toEqual({ t: 'no', why: 'gone' });
});

test('leaving on purpose takes effect at once', () => {
  const { room, a, b } = fight();
  b.say({ t: 'leave' });
  pass(room, 0.05);
  expect(a.state.w.players).toHaveLength(1);
});

test('a computer that has gone silent counts as dropped out', () => {
  const { room, a, b } = fight();
  pass(room, 13, a);
  expect(b.line.closed).toBe(true);
  expect(a.state.w.players.map(p => p.away)).toEqual([false, true]);
});

test('opening the same place twice closes the first, and tells it not to fight back', () => {
  const { room, b } = fight(), { key, id } = b.last('you')!;
  const again = connect(room, { key });
  expect(again.id).toBe(id);
  expect(b.last('no')).toEqual({ t: 'no', why: 'moved' });
  b.drop(); // the old connection closing later must not mark them as away
  pass(room, 0.05);
  expect(me(again).away).toBe(false);
});

test('the fight waits while nobody is connected', () => {
  const { room, a, b } = fight(), { key } = a.last('you')!;
  pass(room, 0.05);
  const { time } = a.state.w;
  a.drop();
  b.drop();
  pass(room, 10);
  const back = connect(room, { key });
  pass(room, 0.05);
  expect(back.state.w.time).toBeLessThan(time + 0.2);
  expect(room.empty).toBe(false);
  back.say({ t: 'leave' });
  pass(room, 31);
  expect(room.empty).toBe(true);
});

test('when the fight ends everyone gets their own result, then the lobby opens again', () => {
  const { room, a, b } = fight();
  a.say({ t: 'cast', score: { ...SCORE, hits: [], swapped: [] } });
  room.world.golem!.hp = 1;
  a.say({ t: 'move', x: me(a).x, z: 7, aim: 0, release: true });
  pass(room, 2, a, b);
  expect(a.last('over')).toMatchObject({ phase: 'won', stats: { casts: 1 } });
  expect(b.last('over')).toMatchObject({ phase: 'won', stats: { casts: 0 } });
  expect(a.got.filter(m => m.t === 'over')).toHaveLength(1);
  b.say({ t: 'ready', on: true }); // quick to the lobby, before it has opened
  pass(room, 4, a, b);
  expect(a.state).toMatchObject({ ready: [b.id], w: { phase: 'practice' } });
  expect(a.state.w.players.map(p => [p.hp, p.down])).toEqual([[100, false], [100, false]]);
  for (const f of [a, b]) f.say({ t: 'ready', on: true });
  pass(room, 3.1, a, b);
  expect(a.state.w.phase).toBe('fight');
});

test('a connection that never says hello is closed', () => {
  const room = new Room('BCDF'), silent = connect(room, null);
  pass(room, 13);
  expect(silent.line.closed).toBe(true);
  expect(room.empty).toBe(true);
});

test('codes, names and scores are tidied or refused', () => {
  for (let i = 0; i < 50; i++) { const c = newCode(Math.random); expect(readCode(c)).toBe(c); }
  expect(readCode(' bc-df ')).toBe('BCDF');
  expect([readCode('BCD'), readCode('BCDFG'), readCode('ABCD'), readCode('')]).toEqual([null, null, null, null]);
  expect([readName('  Ada\n  L '), readName(''), readName(7), readName('🧙'.repeat(40))]).toEqual(['Ada L', 'Wizard', 'Wizard', '🧙'.repeat(14)]);
  expect(readScore({ ...SCORE, mix: 'steam' })?.mix).toBe('steam');
  expect([{ ...SCORE, mix: 'hail' }, { ...SCORE, mix: 'toString' }, { ...SCORE, spell: 'x' }, { ...SCORE, quality: NaN }, null].map(readScore)).toEqual([null, null, null, null, null]);
});

test('the team picks the dragon in the lobby, which clears everyone’s ready and sets the next fight', () => {
  const room = new Room('BCDF', () => 0.5), a = connect(room), b = connect(room);
  pass(room, 0.05, a, b);
  expect(a.state.boss).toBe('golem');
  a.say({ t: 'ready', on: true });
  b.say({ t: 'boss', boss: 'dragon' });
  pass(room, 0.1, a, b);
  expect(a.state).toMatchObject({ boss: 'dragon', ready: [], starting: null });
  expect(a.state.w.golem).toMatchObject({ dummy: true, boss: 'dragon' }); // the target now stands in for the dragon
  a.say({ t: 'ready', on: true });
  b.say({ t: 'ready', on: true });
  pass(room, 3.1, a, b);
  expect(a.state.w).toMatchObject({ phase: 'fight' });
  expect(a.state.w.golem).toMatchObject({ dummy: false, boss: 'dragon', maxHp: 340 * 1.9 });
});

test('a boss that does not exist, or a pick in the middle of a fight, changes nothing', () => {
  const { room, a } = fight();
  a.say({ t: 'boss', boss: 'dragon' });
  pass(room, 0.1, a);
  expect(a.state.boss).toBe('golem');
  const lobby = new Room('BCDF'), c = connect(lobby);
  c.raw(JSON.stringify({ t: 'boss', boss: 'unicorn' }));
  pass(lobby, 0.1, c);
  expect(c.state.boss).toBe('golem');
});

test('the team can pick the tree or the kraken, and everyone sees its saplings or its tide', () => {
  for (const boss of ['tree', 'kraken'] as const) {
    const room = new Room('BCDF'), a = connect(room), b = connect(room);
    a.say({ t: 'boss', boss });
    pass(room, 0.1, a, b);
    a.say({ t: 'ready', on: true });
    b.say({ t: 'ready', on: true });
    pass(room, 3.3, a, b);
    expect(b.state.w.golem).toMatchObject({ boss, dummy: false, maxHp: 400 * 1.9 });
    Object.assign(room.world.golem!, { plantIn: 0.01, tideIn: 0.01 });
    pass(room, 0.3, a, b);
    if (boss === 'tree') expect(b.state.w.golem!.saplings.length).toBeGreaterThan(0);
    else expect(b.state.w.golem!.tide).toBeGreaterThan(0);
  }
});

test('a wizard whose screen has not shown the tide yet is not pulled back for walking at full speed', () => {
  const { room, a, b } = fight();
  Object.assign(room.world.golem!, { boss: 'kraken', state: 'rest', timer: 99, tide: 99, tideIn: 99 });
  pass(room, 1.4, a, b);
  room.world.golem!.tide = 6.9;
  let x = me(a).x, way = 1;
  for (let t = 0; t < 6; t += 0.05) {
    if (Math.abs(x + way * 0.25) > 6) way = -way;
    x += way * 0.25; // 5 a second, a normal walk
    a.say({ t: 'move', x, z: 7, aim: 0 });
    pass(room, 0.05, b);
  }
  expect(a.last('put')).toBeUndefined();
});

const ARLO: Build = { character: 'arlo', elements: ['fire', 'wind', 'storm'] }, SABLE: Build = { character: 'sable', elements: ['frost', 'water', 'stone'] };
/** Two friends in a fight, each with a build. */
function builtFight() {
  const room = new Room('BCDF', () => 0.5), a = connect(room, { build: ARLO }), b = connect(room, { build: SABLE });
  for (const f of [a, b]) f.say({ t: 'ready', on: true });
  pass(room, 3.1, a, b);
  return { room, a, b };
}
const score = (spell: string) => ({ ...SCORE, spell }) as Extract<ToServer, { t: 'cast' }>['score'];

test('everyone brings their own build, and keeps it into the fight', () => {
  const { a, b } = builtFight();
  expect(a.state.w.phase).toBe('fight');
  expect([me(a).kit, me(b).kit]).toEqual([kitOf(ARLO), kitOf(SABLE)]);
});

test('an old copy of the game, without a build, still gets the wizard it knows', () => {
  const room = new Room('BCDF'), a = connect(room), b = connect(room, { build: { character: 'arlo', elements: ['fire', 'fire', 'fire'] } as Build });
  pass(room, 0.05);
  for (const f of [a, b]) expect(me(f)).toMatchObject({ kit: NEUTRAL, maxHp: 100 });
});

test('a build can be changed while practising, which takes back being ready, and never in a fight', () => {
  const room = new Room('BCDF'), a = connect(room, { build: ARLO }), b = connect(room, { build: SABLE });
  a.say({ t: 'ready', on: true });
  a.say({ t: 'build', build: SABLE });
  pass(room, 0.05);
  expect(me(a).kit).toBe(kitOf(SABLE));
  expect(a.state.ready).toEqual([]);
  a.say({ t: 'build', build: 'nonsense' as unknown as Build });
  pass(room, 0.05);
  expect(me(a).kit).toBe(kitOf(SABLE));
  for (const f of [a, b]) f.say({ t: 'ready', on: true });
  pass(room, 3.1, a, b);
  expect(a.state.w.phase).toBe('fight');
  a.say({ t: 'build', build: ARLO });
  pass(room, 0.05);
  expect(me(a).kit).toBe(kitOf(SABLE));
});

test('the server refuses spells outside the build, on cooldown or without mana, whatever the browser says', () => {
  const { room, a } = builtFight();
  const cast = (spell: string) => { a.say({ t: 'cast', score: score(spell) }); return a.last('cast')!.result; };
  expect(cast('water')).toMatchObject({ outcome: null, refused: 'unknown' });
  expect(cast('doom')).toMatchObject({ outcome: null, refused: 'unknown' });
  expect(cast('fire').outcome).toBe('work');
  expect(cast('fire')).toMatchObject({ outcome: null, refused: 'cooling' });
  room.world.players[0].mana = 1;
  expect(cast('storm')).toMatchObject({ outcome: null, refused: 'mana' });
});

test('a score for a signature spell is checked like any other', () => {
  expect(readScore({ ...SCORE, spell: 'dash' })).toMatchObject({ spell: 'dash' });
  expect(readScore({ ...SCORE, spell: 'dash', mix: 'steam' })).toBeNull();
  expect(readScore({ ...SCORE, spell: 'toString' })).toBeNull();
});

test('a Blade dash may carry a wizard further than walking', () => {
  const { room, a } = builtFight(), p = room.world.players[0];
  a.say({ t: 'cast', score: score('dash') });
  a.say({ t: 'move', x: p.x, z: p.z, aim: 0, release: true });
  pass(room, 0.1, a);
  const from = { x: p.x, z: p.z };
  for (let i = 1; i <= 4; i++) { a.say({ t: 'move', x: from.x, z: from.z - i * 1.6, aim: 0 }); pass(room, 0.1, a); }
  expect(from.z - p.z).toBeCloseTo(6.4, 1);
});

test('Rewind puts the wizard back on their own computer too', () => {
  const { room, b } = builtFight(), p = room.world.players[1], from = p.z;
  for (let i = 1; i <= 20; i++) { b.say({ t: 'move', x: p.x, z: from - i * 0.2, aim: 0 }); pass(room, 0.05, b); }
  b.say({ t: 'cast', score: score('rewind') });
  b.say({ t: 'move', x: p.x, z: p.z, aim: 0, release: true });
  pass(room, 0.05, b);
  expect(b.last('put')).toMatchObject({ z: p.z });
  expect(p.z).toBeCloseTo(from, 0);
  b.say({ t: 'move', x: p.x, z: from - 4, aim: 0 }); // sent before the news reached them
  expect(from - p.z).toBeLessThan(0.6);
});

test('what only the server needs is not sent, and a state stays small', () => {
  const { room, a, b } = builtFight();
  pass(room, 4, a, b);
  expect(me(b)).not.toHaveProperty('trail');
  expect(JSON.stringify(a.state).length).toBeLessThan(3500);
});

test('weapons work online: a click attacks, a held button keeps attacking, and everyone sees what flies', () => {
  const room = new Room('BCDF', () => 0.5), a = connect(room, { build: { character: 'wick', elements: ['fire', 'water', 'frost'] } }), b = connect(room);
  pass(room, 0.1, a, b);
  const p = () => me(a), move = (more: object) => a.say({ t: 'move', x: p().x, z: p().z, aim: 0, ...more });
  move({ release: true });
  pass(room, 0.05, a, b);
  expect(b.state.w.strikes).toMatchObject([{ kind: 'flame', by: a.id }]);
  expect(b.got.some(m => m.t === 'state' && m.events.some(e => e.type === 'strike' && e.who === a.id))).toBe(true);
  pass(room, 3, a, b);
  expect(b.state.w.strikes).toEqual([]);
  const from = a.got.length;
  for (let i = 0; i < 40; i++) { move({ strike: true }); pass(room, 0.05, a, b); }
  const struck = a.got.slice(from).flatMap(m => (m.t === 'state' ? m.events : [])).filter(e => e.type === 'strike').length;
  expect(struck).toBeGreaterThan(1);
  expect(struck).toBeLessThan(5);
  move({ strike: 'yes' });
  a.say({ t: 'build', build: { character: 'arlo', elements: ['fire', 'water', 'frost'] } });
  pass(room, 0.05, a, b);
  expect(b.state.w.strikes).toEqual([]);
});

/** Friends who have chosen to fight each other. */
function duel(n = 2, format = 0) {
  const room = new Room('BCDF', () => 0.5), all = Array.from({ length: n }, (_, i) => connect(room, { name: ['Ada', 'Grace', 'Alan', 'Edsger'][i] }));
  all[0].say({ t: 'duel', format });
  for (const f of all) f.say({ t: 'ready', on: true });
  pass(room, 3.1, ...all);
  return { room, all, a: all[0], b: all[1] };
}

test('friends can choose to fight each other, and go back to a boss', () => {
  const room = new Room('BCDF'), a = connect(room), b = connect(room);
  a.say({ t: 'ready', on: true });
  b.say({ t: 'duel', format: 0 });
  pass(room, 0.05);
  expect(a.state).toMatchObject({ duel: 0, ready: [], w: { phase: 'practice', duel: null } });
  b.say({ t: 'duel', format: 2 });
  pass(room, 0.05);
  expect(a.state.duel).toBe(2);
  a.say({ t: 'boss', boss: 'golem' }); // the boss that was chosen before the duel
  pass(room, 0.05);
  expect(a.state).toMatchObject({ duel: null, boss: 'golem' });
});

test.each([9, -1, 1.5, '2', null, undefined])('a kind of duel that does not exist changes nothing: %s', format => {
  const room = new Room('BCDF'), a = connect(room);
  a.say({ t: 'duel', format } as never);
  pass(room, 0.05);
  expect(a.state.duel).toBeNull();
});

test('a duel starts with everyone in the arena on their own side, facing the middle', () => {
  const { a, b } = duel();
  expect(a.state).toMatchObject({ w: { phase: 'fight', duel: { format: 0, winner: null }, land: { place: 'duel' } } });
  expect([me(a).side, me(b).side]).toEqual([0, 1]);
  expect(me(a).z).toBeGreaterThan(8);
  expect(me(b).z).toBeLessThan(-8);
  a.say({ t: 'duel', format: 1 }); // too late to change it
  expect(a.state.duel).toBe(0);
  const pairs = duel(4, 2);
  expect(pairs.all.map(f => me(f).side)).toEqual([0, 1, 0, 1]);
});

test('everyone hears for themselves whether they won the duel, and who did', () => {
  const { room, a, b } = duel();
  room.world.players[1].hp = 1;
  room.world.players[1].x = 13; // in the ring of fire once it closes
  room.world.time = 121;
  pass(room, 1.5, a, b);
  expect(a.last('over')).toMatchObject({ phase: 'won', winners: ['Ada'] });
  expect(b.last('over')).toMatchObject({ phase: 'lost', winners: ['Ada'] });
  pass(room, 4.1, a, b);
  expect(a.state).toMatchObject({ duel: 0, w: { phase: 'practice', duel: null } });
});

test('when the last two fall together nobody wins, and leaving a duel gives it to the other', () => {
  const both = duel();
  for (const p of both.room.world.players) Object.assign(p, { hp: 0.5, x: 13, z: 0 });
  both.room.world.time = 200;
  both.room.world.players[1].z = 1;
  pass(both.room, 2, both.a, both.b);
  expect(both.a.last('over')!.winners!.length).toBeLessThan(2);
  const left = duel();
  left.b.say({ t: 'leave' });
  pass(left.room, 0.1, left.a);
  expect(left.a.last('over')).toMatchObject({ phase: 'won', winners: ['Ada'] });
});

test('a push in a duel may carry a wizard further than walking', () => {
  const { room, a, b } = duel(), p = room.world.players[1];
  Object.assign(room.world.players[0], { x: 0, z: -5 });
  a.say({ t: 'move', x: 0, z: -5, aim: 0 });
  room.world.players[0].staff = [{ kind: 'wind', power: 1, size: 1, great: false, readyIn: 0, left: 9 }];
  p.dodge.left = 0;
  pass(room, 0.05, a, b);
  a.say({ t: 'move', x: 0, z: -5, aim: 0, release: true });
  room.tick(0.05);
  const push = b.state.events.find(e => e.type === 'shoved');
  expect(push).toMatchObject({ who: b.id });
  for (let i = 0; i < 3; i++) b.say({ t: 'move', x: p.x, z: p.z, aim: 0 }); // uses nothing up
  expect((room as any).seats[1].reach).toBeGreaterThan(8);
});

test('a state of a duel between four stays small, and leaves out the stand-in for a boss', () => {
  const room = duel(4), text = JSON.stringify(room.a.state);
  expect(room.a.state.w.golem).toBeNull();
  expect(room.a.state.w.players.every(p => p.body)).toBe(true);
  expect(text.length).toBeLessThan(9000);
});

// --- Special characters. Wick stands in for one here. ---

const WICK: Build = { character: 'wick', elements: ['storm', 'fire', 'stone'] };
const TUNING = readTuning({ health: 1.5 });
async function locked(run: (room: Room) => Promise<void>) {
  SPECIAL.add('wick');
  try { await run(new Room('BCDF', () => 0.5, async pass => { if (pass === 'broken') throw new Error('offline'); return pass === 'good' ? { character: 'wick', tuning: TUNING } : pass === 'other' ? { character: 'sable', tuning: TUNING } : null; })); } finally { SPECIAL.clear(); tune('wick', readTuning(null)); }
}
const settled = () => new Promise(r => setTimeout(r));

test('a special character is only for whoever has a pass for it', () => locked(async room => {
  for (const pass of [undefined, 'bad', 'other', 'broken', 7 as never]) {
    const sly = connect(room, { build: WICK, pass });
    await settled();
    expect([sly.last('no'), sly.line.closed]).toEqual([{ t: 'no', why: 'locked' }, true]);
  }
  const normal = loadout(kitOf(WICK))!.maxHp, owner = connect(room, { build: WICK, pass: 'good' }), friend = connect(room, { build: ARLO });
  await settled();
  pass(room, 0.05);
  expect(me(owner)).toMatchObject({ kit: kitOf(WICK), maxHp: Math.round(normal * 1.5) });
  expect(me(friend).kit).toBe(kitOf(ARLO));
}));

test('changing to a special character needs a pass too, and coming back to one doesn’t', () => locked(async room => {
  const a = connect(room, { build: ARLO });
  a.say({ t: 'build', build: WICK });
  await settled();
  pass(room, 0.05);
  expect(me(a).kit).toBe(kitOf(ARLO));
  a.say({ t: 'build', build: WICK, pass: 'good' });
  await settled();
  pass(room, 0.05);
  expect(me(a).kit).toBe(kitOf(WICK));
  const { key } = a.last('you')!;
  a.drop();
  const back = connect(room, { build: WICK, key, pass: 'used up' });
  pass(room, 0.05);
  expect(me(back).kit).toBe(kitOf(WICK));
}));

test('someone who leaves while their pass is checked is not let in', () => locked(async room => {
  const a = connect(room, { build: WICK, pass: 'good' });
  a.drop();
  await settled();
  expect(room.empty).toBe(true);
}));

// --- Two who were found for each other ---

const quick = () => new Room('BCDF', () => 0.5, undefined, true);

test('a found opponent: it is a duel of two, whatever anyone asks for', () => {
  const room = quick(), a = connect(room);
  pass(room, 0.05, a);
  expect(a.state).toMatchObject({ quick: true, duel: 0 });
  const b = connect(room, { name: 'Grace' }), c = connect(room, { name: 'Eve' });
  expect(c.last('no')).toEqual({ t: 'no', why: 'full' });
  a.say({ t: 'boss', boss: 'dragon' });
  a.say({ t: 'duel', format: 2 });
  for (const f of [a, b]) f.say({ t: 'ready', on: true });
  pass(room, 3.1, a, b);
  expect(a.state).toMatchObject({ boss: 'golem', duel: 0, w: { phase: 'fight', duel: { winner: null } } });
});

test('a room looks for an opponent only while exactly one wizard waits in it', () => {
  const room = quick();
  expect(room.wants).toBe(false);
  const a = connect(room);
  expect(room.wants).toBe(true);
  room.again();
  expect(a.last('again')).toEqual({ t: 'again' });
  const coming = connect(room, null); // connected, but hasn’t said who they are
  expect(room.wants).toBe(false);
  coming.say({ t: 'hello', name: 'Grace' });
  expect(room.wants).toBe(false);
  coming.say({ t: 'leave' });
  expect(room.wants).toBe(true);
  a.drop();
  expect(room.wants).toBe(false);
  const friends = new Room('GHJK');
  connect(friends);
  expect(friends.wants).toBe(false);
});

test('when the opponent leaves in the middle, the duel is won, and the room looks for another', () => {
  const room = quick(), a = connect(room), b = connect(room);
  for (const f of [a, b]) f.say({ t: 'ready', on: true });
  pass(room, 3.1, a, b);
  b.say({ t: 'leave' });
  pass(room, 0.1, a);
  expect(a.last('over')).toMatchObject({ phase: 'won' });
  expect(room.wants).toBe(false);
  pass(room, 4.1, a);
  expect(a.state.w.phase).toBe('practice');
  expect(room.wants).toBe(true);
});

test('whoever keeps a found opponent waiting too long makes room for another', () => {
  const room = quick(), a = connect(room), b = connect(room);
  a.say({ t: 'ready', on: true });
  pass(room, 40, a, b);
  expect(b.line.closed).toBe(false);
  b.say({ t: 'ready', on: true });
  b.say({ t: 'ready', on: false });
  pass(room, 4, a, b);
  expect(b.line.closed).toBe(false);
  pass(room, 42, a, b);
  expect(b.last('no')).toEqual({ t: 'no', why: 'slow' });
  expect([a.line.closed, b.line.closed, room.wants]).toEqual([false, true, true]);
});
