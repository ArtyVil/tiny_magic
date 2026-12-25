import { addCasts, mostCasts, type Casts } from '../casting/rapid';
import { tune } from '../game/loadout';
import { SPECIAL, readTuning } from '../game/specials';
import { MIX_IDS, type CastId, type CharacterId } from '../spells';
import { browserStorage, dropStore, loadKept, loadStore, readSaved, saveKept, saveStore, type Kept, type Saved } from '../ui/store';

const ANSWER_MS = 12_000, SEND_AFTER = 1500, RETRY_AFTER = 30_000, COUNT_AFTER = 20_000;
const UNREACHED = 'Accounts can’t be reached right now. You can go on playing, and try again later.';

export interface Answer { ok: boolean; /** 0 when nobody answered. */ status: number; /** What went wrong, in words for the player. */ text: string; data: any }
/** What the server says about an account. */
type Told = Omit<Kept, 'unsent'> & { save: unknown };

/** Puts two sets of progress together. Nothing that was found is lost. `mine` says whose character and settings count, if both have them. */
export function join(account: unknown, here: Saved, mine: boolean): Saved {
  const there = readSaved(account), known = (account ?? {}) as { settings?: unknown }, runs = [there.run, here.run].filter(r => r !== null);
  return {
    found: MIX_IDS.filter(m => there.found.includes(m) || here.found.includes(m)),
    run: runs.length ? Math.min(...runs) : null,
    casts: mostCasts(there.casts, here.casts),
    build: mine ? here.build ?? there.build : there.build ?? here.build,
    settings: mine || !known.settings ? here.settings : { ...there.settings, quality: here.settings.quality, touch: here.settings.touch }, // those two belong to the device
  };
}

/** Whether two sets of progress have found, run and cast the same. */
const same = (a: Saved, b: Saved): boolean => a.found.length === b.found.length && a.run === b.run && countOf(a.casts) === countOf(b.casts);
const countOf = (casts: Casts): number => Object.values(casts).reduce((sum, n) => sum + n, 0);

/** Who is signed in, and their progress. Everything is written to this browser first, so the game never waits for the network. */
export class Account {
  /** The progress to play with: the account's, or the guest's. It stays the same object. */
  readonly saved: Saved;
  /** Whose progress it is, or null for a guest. */
  kept: Kept | null;
  /** The server has said this visit that they are signed in. */
  live = false;
  /** They were signed in once, and no longer are. */
  ended = false;
  /** Whether there are accounts here at all. Not known before the first answer. */
  on = false;
  notice = '';
  /** Something to show has changed. */
  onChange: () => void = () => {};
  /** The progress was replaced by the account's. */
  onProgress: () => void = () => {};

  /** Counts changes, to see whether there were more while the last were being sent. */
  private changes = 0;
  private sending: Promise<void> | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** Something will be sent soon. */
  private due = false;

  constructor(private readonly storage = browserStorage(), private readonly send: typeof fetch = (...a) => fetch(...a)) {
    this.kept = loadKept(storage);
    this.saved = loadStore(storage, this.kept?.id);
    this.settle();
  }

  /** Whether this player may play a character. */
  owns(character: string): boolean { return !SPECIAL.has(character) || !!this.kept?.admin && this.kept.specials.some(s => s.character === character); }

  /** Asks who is signed in, and for the notice. */
  async start(): Promise<void> {
    await Promise.all([this.refresh(), this.ask('GET', '/notice').then(a => { if (a.ok && typeof a.data.text === 'string') { this.notice = a.data.text; this.onChange(); } })]);
  }

  /** Asks who is signed in and what they may do. */
  async refresh(): Promise<void> {
    const { ok, status, data } = await this.ask('GET', '/me');
    this.on = status !== 0 ? ok || status >= 500 && status !== 501 : this.kept !== null;
    if (ok && data.account) this.enter(data.account);
    else if (ok && this.kept) this.lapse();
    this.onChange();
  }

  /** Keeps a change, here at once and with the account shortly after. */
  save(): void { if (this.write()) this.later(SEND_AFTER); }

  /** Counts a spell that worked, and gives back how often it has. These come all the time, so they are sent together. */
  count(spell: CastId): number {
    const { casts } = this.saved, times = casts[spell] = (casts[spell] ?? 0) + 1;
    if (this.write() && !this.due) this.later(COUNT_AFTER);
    return times;
  }

  /** Keeps the progress here. Gives back whether it is to be sent as well. */
  private write(): boolean {
    saveStore(this.saved, this.storage, this.kept?.id);
    if (!this.kept) return false;
    this.changes++;
    this.keep({ unsent: true });
    return true;
  }

  /** Sends what the account doesn't have yet. Gives back whether it has everything now. */
  async flush(): Promise<boolean> {
    this.stop();
    if (this.sending) await this.sending;
    if (!this.kept?.unsent) return true;
    if (!this.live) { if (!this.ended) await this.refresh(); if (!this.live) { if (!this.ended) this.later(RETRY_AFTER); return false; } }
    await (this.sending ??= this.put().finally(() => { this.sending = null; }));
    return !this.kept?.unsent;
  }

  /** The page is closing, so this goes without waiting for an answer. */
  last(): void { if (this.live && this.kept?.unsent) void this.ask('PUT', '/save', this.parcel(), true); }

  // --- What the player does ---

  async signIn(name: string, password: string): Promise<string | null> { return this.take(await this.ask('POST', '/in', { name, password })); }
  /** Makes an account. Gives the recovery code, or what went wrong. */
  async signUp(name: string, password: string): Promise<{ code: string } | string> { return this.withCode(await this.ask('POST', '/join', { name, password })); }
  async recover(name: string, code: string, password: string): Promise<{ code: string } | string> { return this.withCode(await this.ask('POST', '/recover', { name, code, password })); }
  async changePassword(now: string, password: string): Promise<string | null> { return this.checked(await this.ask('POST', '/password', { now, password })); }
  async newCode(now: string): Promise<{ code: string } | string> {
    const a = await this.ask('POST', '/code', { now });
    return this.checked(a) ?? { code: a.data.code };
  }

  /** Signs out, here or everywhere. The guest's progress comes back. */
  async signOut(everywhere = false): Promise<string | null> {
    await this.flush();
    const a = await this.ask('POST', '/out', { everywhere });
    if (!a.ok) return a.text;
    this.forget();
    return null;
  }

  /** Deletes the account. The progress stays in this browser, as a guest's. */
  async leave(now: string): Promise<string | null> {
    const a = await this.ask('POST', '/leave', { now }), trouble = this.checked(a);
    if (trouble) return trouble;
    saveStore(this.saved, this.storage);
    this.keep({ unsent: false });
    this.forget();
    return null;
  }

  /** Something that shows the match server that a special character is this player's. */
  async pass(character: CharacterId | undefined): Promise<string | undefined> {
    return character && SPECIAL.has(character) ? (await this.ask('POST', '/pass', { character })).data.pass : undefined;
  }

  /** Asks the accounts server something. It never throws. */
  async ask(method: string, path: string, body?: unknown, keepalive = false): Promise<Answer> {
    try {
      const answer = await this.send(`/api${path}`, { method, keepalive, credentials: 'same-origin', signal: AbortSignal.timeout(ANSWER_MS), ...(method !== 'GET' && { body: JSON.stringify(body ?? {}), headers: { 'Content-Type': 'application/json' } }) });
      const data = await answer.json().catch(() => null); // a page instead of an answer means that nobody is there
      if (data === null) return { ok: false, status: answer.status === 404 ? 404 : 0, text: UNREACHED, data: {} };
      return { ok: answer.ok, status: answer.status, text: answer.ok ? '' : typeof data.text === 'string' ? data.text : UNREACHED, data };
    } catch { return { ok: false, status: 0, text: UNREACHED, data: {} }; }
  }

  // --- Inside ---

  private take(a: Answer): string | null {
    if (!a.ok) return a.text;
    this.enter(a.data.account);
    this.onChange();
    return null;
  }
  private withCode(a: Answer): { code: string } | string { return this.take(a) ?? { code: a.data.code }; }
  /** After anything only someone who is signed in can do. */
  checked(a: Answer): string | null {
    if (a.status === 401) { this.lapse(); this.onChange(); }
    return a.ok ? null : a.text;
  }

  /** The server knows who this is. Puts their progress and what is here together. */
  private enter({ save, ...me }: Told) {
    const { storage, saved } = this, known = readSaved(save), again = this.kept?.id === me.id, mine = again && this.kept!.unsent;
    let here = { ...saved };
    if (!again) { // the guest's progress moves in, with anything left from an earlier visit
      const guest = loadStore(storage), left = loadStore(storage, me.id);
      here = { ...join({ found: left.found, run: left.run }, guest, true), casts: addCasts(mostCasts(left.casts, known.casts), guest.casts) }; // what a guest cast comes on top
      saveStore({ ...guest, found: [], build: null, run: null, casts: {} }, storage);
    }
    const all = join(save, here, mine), news = !again || !save || !same(all, known);
    this.replace(all);
    this.kept = { ...me, unsent: mine || news };
    Object.assign(this, { live: true, ended: false, on: true });
    saveKept(this.kept, storage);
    saveStore(saved, storage, me.id);
    this.settle();
    this.onProgress();
    if (this.kept.unsent) this.later(0);
  }

  /** The session is over. Their progress stays here until they sign in again or sign out. */
  private lapse() { Object.assign(this, { live: false, ended: true }); }

  /** Goes back to playing as a guest. */
  private forget() {
    this.stop();
    if (this.kept && !this.kept.unsent) dropStore(this.kept.id, this.storage); // what the account has needn't stay here
    this.kept = null;
    saveKept(null, this.storage);
    Object.assign(this, { live: false, ended: false });
    this.replace(loadStore(this.storage));
    this.settle();
    this.onProgress();
    this.onChange();
  }

  private replace({ settings, ...rest }: Saved) {
    Object.assign(this.saved, rest);
    Object.assign(this.saved.settings, settings); // an open settings menu holds on to this one
  }

  /** Uses the numbers of their special characters, and lets go of a character they may no longer play. */
  private settle() {
    for (const { character, tuning } of this.kept?.specials ?? []) if (SPECIAL.has(character)) tune(character as CharacterId, readTuning(tuning));
    if (this.saved.build && !this.owns(this.saved.build.character)) this.saved.build = null;
  }

  private keep(change: Partial<Kept>) {
    if (!this.kept) return;
    const was = this.kept.unsent;
    Object.assign(this.kept, change);
    saveKept(this.kept, this.storage);
    if (was !== this.kept.unsent) this.onChange();
  }

  private later(ms: number) {
    this.stop();
    this.due = true;
    this.timer = setTimeout(() => void this.flush(), ms);
  }
  private stop() {
    clearTimeout(this.timer);
    this.due = false;
  }

  private parcel() {
    const { found, run, casts, build, settings: { quality: _, touch: __, ...settings } } = this.saved;
    return { found, run, casts, build, settings };
  }

  private async put() {
    const { changes, kept } = this, a = await this.ask('PUT', '/save', this.parcel());
    if (this.kept !== kept) return; // someone else has signed in since
    if (a.status === 401) { this.lapse(); this.onChange(); return; }
    if (a.status === 400 || a.status === 413) return; // sending the same again won't help
    if (!a.ok) { this.later(RETRY_AFTER); return; }
    const { found, run, casts } = join(a.data.save, this.saved, true);
    if (!same({ ...this.saved, found, run, casts }, this.saved)) { Object.assign(this.saved, { found, run, casts }); saveStore(this.saved, this.storage, kept!.id); } // from another device
    if (changes === this.changes) this.keep({ unsent: false });
    else this.later(SEND_AFTER);
  }
}
