import '@fontsource-variable/grandstander/wght.css';
import './ui/styles.css';
import { scoreChant, type CastScore } from './casting/chant';
import { scoreRune } from './casting/rune';
import { Controls } from './controls';
import { cast, createWorld, step } from './game/world';
import type { MixId } from './spells';
import { Hud } from './ui/hud';
import { Screens } from './ui/screens';
import { loadStore, saveStore, type Settings } from './ui/store';
import { VoiceStatus } from './ui/voice-status';
import { SceneView } from './view/scene';
import { Listener } from './voice/listener';

/** Seconds to watch the last blow before the result covers it. */
const RESULT_DELAY = 1.6;

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const saved = loadStore();
const view = new SceneView(canvas);
const controls = new Controls(canvas);
const listener = new Listener();
const voice = new VoiceStatus(loadVoice);
let hud = new Hud();

const game = {
  world: createWorld('practice'),
  random: Math.random,
  /** A scored cast, waiting for the pause after a fizzle to end. */
  waiting: null as CastScore | null,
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

function applySettings(s: Settings) {
  controls.speed = s.mouse;
  view.shake = s.shake;
  hud.flashes = s.flashes;
  view.setQuality(s.quality === 'auto' ? 2 : s.quality);
  document.documentElement.classList.toggle('large', s.largeText);
}

function begin(phase: 'practice' | 'fight') {
  Object.assign(game, { world: createWorld(phase), waiting: null, over: 0, isNew: [] });
  game.world.paused = true;
  const old = hud;
  hud = new Hud();
  hud.flashes = saved.settings.flashes;
  old.root.replaceWith(hud.root);
  controls.aim = controls.pitch = 0;
  void resume();
}

async function resume() {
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
    microphone = microphone.then(() => listener.start());
  }
}, cancelled => {
  if (!listener.microphone) return;
  const { world } = game;
  microphone = microphone.then(async () => {
    const { heard, clarity } = await listener.stop();
    if (cancelled) hud.clearCast();
    else if (game.world === world) submit(scoreChant(heard, clarity));
  });
});

function submit(score: CastScore) {
  if (game.world.phase === 'practice' || game.world.phase === 'fight') game.waiting = score;
}

function judgeWaiting() {
  const w = game.world, score = game.waiting;
  if (!score || (score.kind === 'judged' && w.player.castPause > 0)) return;
  game.waiting = null;
  const result = cast(w, score, game.random);
  hud.showCast(result, w.stats.retriesInRow);
  if (result.outcome !== 'altered') return;
  const mix = result.kind as MixId;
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

let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)), w = game.world;
  last = now;
  if (!w.paused) {
    judgeWaiting();
    const events = step(w, dt, controls.read(), game.random);
    view.react(events);
    hud.react(events);
    if ((w.phase === 'won' || w.phase === 'lost') && (game.over += dt) >= RESULT_DELAY) stopFor(() => screens.result(w, game.isNew));
  } else if (screens.open === 'title') controls.aim = Math.sin(now / 9000) * 0.5 + 0.35;
  hud.root.hidden = screens.open === 'title';
  voice.root.hidden = screens.open !== null && screens.open !== 'title' && screens.open !== 'pause';
  hud.update(w, controls.strokeSoFar(), dt);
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
