import '@fontsource-variable/grandstander/wght.css';
import './ui/styles.css';
import { scoreChant, type CastScore } from './casting/chant';
import { nextToCast } from './casting/waiting';
import { scoreRune } from './casting/rune';
import { Controls } from './controls';
import { cast, createWorld, step, type GameEvent } from './game/world';
import type { MixId } from './spells';
import { playSound, setQuiet, setVolume, startSound, type SoundName } from './ui/sound';
import { Hud } from './ui/hud';
import { Screens } from './ui/screens';
import { loadStore, saveStore, type Settings } from './ui/store';
import { VoiceStatus } from './ui/voice-status';
import { QualityControl, type Quality } from './view/quality';
import { SceneView } from './view/scene';
import { Listener } from './voice/listener';

/** Seconds to watch the last blow before the result covers it. */
const RESULT_DELAY = 1.6;

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const saved = loadStore();
const view = openView();
const controls = new Controls(canvas);
const listener = new Listener();
const voice = new VoiceStatus(loadVoice);
let hud = new Hud();
let quality = new QualityControl(2);

const game = {
  world: createWorld('practice'),
  random: Math.random,
  /** A scored cast, waiting for the staff to recharge. */
  waiting: null as Extract<CastScore, { kind: 'judged' }> | null,
  /** Seconds since the fight ended. */
  over: 0,
  /** Changed spells made for the first time in this game. */
  isNew: [] as MixId[],
};
game.world.paused = true;

const screens = new Screens({
  practise: () => begin('practice'),
  fight: () => begin('fight'),
  resume: () => void resume(),
  allowMicrophone: () => listener.prepare(),
  change: settings => { applySettings(settings); saveStore(saved); },
}, saved);
document.querySelector('#ui')!.append(hud.root, screens.root, voice.root);

/** Opens the 3D view, or explains why the game can't run. */
function openView() {
  if (document.createElement('canvas').getContext('webgl2')) return new SceneView(canvas);
  const why = document.createElement('p');
  why.setAttribute('role', 'alert');
  why.className = 'no-view';
  why.textContent = 'Tiny Magic needs 3D graphics, and this browser has them turned off. Turn on hardware or graphics acceleration in the browser’s settings, then restart it. Or try another browser.';
  document.querySelector('#ui')!.append(why);
  throw new Error('3D graphics are not available.');
}

function applySettings(s: Settings) {
  controls.speed = s.mouse;
  view.shake = s.shake;
  hud.flashes = s.flashes;
  setVolume(s.volume);
  quality = new QualityControl(2);
  setQuality(s.quality === 'auto' ? 2 : s.quality);
  document.documentElement.classList.toggle('large', s.largeText);
}

let shown = -1;
function setQuality(level: Quality) {
  if (shown !== level) view.setQuality(shown = level);
}

function begin(phase: 'practice' | 'fight') {
  Object.assign(game, { world: createWorld(phase), waiting: null, over: 0, isNew: [] });
  game.world.paused = true;
  const old = hud;
  hud = new Hud();
  hud.flashes = saved.settings.flashes;
  hud.project = (x, y, z) => view.project(x, y, z);
  old.root.replaceWith(hud.root);
  controls.aim = controls.pitch = 0;
  void resume();
}

async function resume() {
  startSound();
  if (await controls.capture()) {
    screens.close();
    game.world.paused = false;
  } else if (screens.open !== 'pause') screens.pause();
}

/** Stops the game, opens a menu and gives the mouse back. */
function stopFor(menu: () => void) {
  game.world.paused = true;
  menu();
  document.exitPointerLock();
}

controls.onPause = () => {
  const { paused, phase } = game.world;
  if (!paused && (phase === 'practice' || phase === 'fight')) stopFor(() => screens.pause());
};
controls.onBook = () => stopFor(() => screens.book());
controls.onEnter = () => { if (game.world.phase === 'practice') begin('fight'); };
controls.onStroke(stroke => submit(scoreRune(stroke, window.innerHeight)));

// Starting and stopping the microphone takes a moment, so they run strictly one after another.
let microphone: Promise<unknown> = Promise.resolve();
controls.onChant(() => {
  const draw = 'Hold the right mouse button and draw a rune instead.';
  if (listener.state === 'loading') hud.note('Voice is still loading.', draw);
  else if (listener.state === 'failed') hud.note('Voice isn’t available.', draw);
  else if (!listener.microphone) stopFor(() => screens.microphone());
  else {
    hud.listening('');
    listener.hurry();
    microphone = microphone.then(() => listener.start());
  }
}, cancelled => {
  if (!listener.microphone) return;
  const { world } = game;
  microphone = microphone.then(async () => {
    const { heard, clarity } = await listener.stop();
    if (cancelled) hud.clearCast();
    else if (listener.microphone && game.world === world) submit(scoreChant(heard, clarity));
  });
});

function submit(score: CastScore) {
  if (game.world.phase !== 'practice' && game.world.phase !== 'fight') return;
  if (score.kind === 'retry') judge(score); // a free retry never costs a cast that is waiting
  else game.waiting = nextToCast(game.waiting, score);
}

function judgeWaiting() {
  const score = game.waiting;
  if (!score || game.world.player.castPause > 0) return;
  game.waiting = null;
  judge(score);
}

function judge(score: CastScore) {
  const w = game.world;
  const result = cast(w, score, game.random), { outcome, kind } = result;
  if (score.kind === 'retry') playSound('retry');
  if (outcome) {
    playSound(outcome);
    view.spells.puff(w, outcome === 'fizzle' ? null : kind);
  }
  hud.showCast(result, w.stats.retriesInRow);
  if (outcome !== 'altered') return;
  const mix = kind as MixId;
  if (saved.found.includes(mix)) return;
  saved.found.push(mix);
  game.isNew.push(mix);
  saveStore(saved);
}

listener.onState = (state, detail) => {
  voice.show(state, detail);
  if (state === 'unplugged' && !game.world.paused) hud.note('The microphone was disconnected.', 'Plug it in and chant again, or draw your spells.');
};
listener.onPartial = text => hud.listening(text);

function loadVoice() {
  listener.load((got, total) => voice.progress(got, total)).catch(() => { /* onState has already explained it */ });
}

const SOUND_OF: Record<string, SoundName> = {
  warn: 'warn', slam: 'slam', throw: 'dodge', charge: 'warn', dodge: 'dodge', 'player-hit': 'hit', blocked: 'blocked', deflected: 'blocked',
  interrupted: 'thud', explode: 'explode', expired: 'fizzle', won: 'win', lost: 'lose',
};
function playEvents(events: GameEvent[]) {
  for (const e of events) {
    if (e.type === 'release') playSound(e.kind as SoundName);
    else if (e.type === 'golem-hit' && !e.steady) playSound('thud');
    else if (SOUND_OF[e.type]) playSound(SOUND_OF[e.type]);
  }
}

let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)), w = game.world;
  if (!w.paused) {
    if (saved.settings.quality === 'auto') setQuality(quality.sample(now - last));
    judgeWaiting();
    const input = controls.read(), events = step(w, dt, input, game.random);
    setQuiet(input.chanting);
    playEvents(events);
    view.react(events);
    hud.react(events);
    if ((w.phase === 'won' || w.phase === 'lost') && (game.over += dt) >= RESULT_DELAY) stopFor(() => screens.result(w, game.isNew));
  } else if (screens.open === 'title') controls.aim = Math.sin(now / 9000) * 0.12 - 0.3;
  last = now;
  hud.root.hidden = screens.open === 'title';
  voice.root.hidden = screens.open !== null && screens.open !== 'title' && screens.open !== 'pause';
  hud.update(w, controls.strokeSoFar(), dt, game.waiting);
  view.draw(w, controls.aim, controls.pitch, dt);
  requestAnimationFrame(frame);
}

window.addEventListener('resize', () => view.resize());
applySettings(saved.settings);
screens.title();
loadVoice();
requestAnimationFrame(frame);

if (import.meta.env.MODE === 'test')
  Object.assign(window, { __tiny: { get world() { return game.world; }, set random(fn: () => number) { game.random = fn; }, listener, controls, view, saved } });
