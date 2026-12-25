import { CHARACTERS } from '../game/characters';
import { TUNABLE, TUNING_RANGE, type Tuning } from '../game/specials';
import type { Account } from '../online/account';
import { RIGHTS, RIGHT_IDS, type Right } from '../online/rights';

interface Found { id: string; name: string; admin: boolean; blocked: boolean; you: boolean; created: string; seen: string; rights?: Right[] }
interface Line { at: string; admin: string; what: string; whom: string | null }
interface Special { character: string; account: string | null; tuning: Tuning }
interface Command { use: string; text: string; needs?: string; run: (rest: string, words: string[]) => Promise<string[]> }
/** Something that stops a command. Its text is shown. */
class Stop extends Error {}

export const DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), TIME = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const DID: Record<string, string> = { block: 'blocked', unblock: 'unblocked', 'sign out': 'signed out', 'reset code': 'made a reset code for', delete: 'deleted', appoint: 'made an admin of', dismiss: 'took admin rights from', 'post notice': 'posted a notice', 'take down notice': 'took down the notice' };
export const named = (id: string) => (CHARACTERS as Record<string, { name: string } | undefined>)[id]?.name ?? id;
/** One line of the log, as a sentence. */
export function told({ at, admin, what, whom }: Line): string {
  const does = what.startsWith('character ') ? `gave or changed ${named(what.slice(10))}${whom ? ` for ${whom}` : ''}` : /^(allow|deny) /.test(what) ? `changed what ${whom} may do (${what})` : `${DID[what] ?? what}${whom ? ` ${whom}` : ''}`;
  return `${TIME.format(new Date(at))}: ${admin} ${does}.`;
}
const listed = (rights: Right[]) => (rights.length ? rights.join(', ') : 'none');

/** Runs what an admin types. It only turns words into requests: the server checks every one, whatever is typed here. */
export class Terminal {
  /** What to do with the next line, when it answers a question. */
  private answer: ((line: string) => Promise<string[]>) | null = null;
  private readonly commands: Record<string, Command>;

  constructor(private readonly account: Pick<Account, 'ask' | 'checked' | 'kept' | 'refresh'>) {
    const act = (what: string, done: (name: string, answer: any) => string) => async (_: string, [name]: string[]) => { const p = await this.find(name); return [done(p.name, await this.ask('POST', '/admin/players', { id: p.id, what }))]; };
    const change = (key: 'allow' | 'deny') => async (_: string, [name, ...words]: string[]) => {
      const p = await this.find(name), given = words.flatMap(w => w.toLowerCase().split(',')).filter(Boolean), rights = given.includes('all') ? RIGHT_IDS : given, wrong = rights.find(r => !(r in RIGHTS));
      if (!rights.length || wrong) throw new Stop(`${wrong ? `There is no right called “${wrong}”.` : 'Say which right.'} There are: ${RIGHT_IDS.join(', ')}, or all.`);
      const now = await this.ask('PUT', '/admin/rights', { id: p.id, [key]: rights });
      return [`${now.name} may now: ${listed(now.rights)}.`];
    };
    this.commands = {
      help: { use: 'help [command]', text: 'Shows the commands, or how to use one.', run: async (_, [name]) => this.help(name) },
      rights: { use: 'rights [name]', text: 'Shows what you may do.', run: async (_, [name]) => this.rights(name) },
      players: { use: 'players [part of a name]', text: 'Lists players.', run: async rest => this.list(`find=${encodeURIComponent(rest)}`) },
      admins: { use: 'admins', text: 'Lists the admins.', run: async () => this.list('admins') },
      show: { use: 'show <name>', text: 'Tells what is known about one player.', run: async (_, [name]) => {
        const p = await this.find(name);
        return [`${p.name}${p.you ? ' (you)' : ''}: ${p.admin ? 'admin' : 'player'}${p.blocked ? ', blocked' : ''}`, `Here since ${DATE.format(new Date(p.created))}, last on ${DATE.format(new Date(p.seen))}.`, ...(p.admin && p.rights ? [`Rights: ${listed(p.rights)}.`] : [])];
      } },
      block: { use: 'block <name>', text: 'Signs a player out and keeps them out.', needs: 'block', run: act('block', name => `${name} is signed out and can’t sign in.`) },
      unblock: { use: 'unblock <name>', text: 'Lets a blocked player back in.', needs: 'block', run: act('unblock', name => `${name} can sign in again.`) },
      signout: { use: 'signout <name>', text: 'Signs a player out on every device.', needs: 'block', run: act('sign out', name => `${name} is signed out on every device.`) },
      reset: { use: 'reset <name>', text: 'Makes a code to set a new password with.', needs: 'reset', run: act('reset code', (name, { code }) => `Give this code to ${name}. With “Forgot password” it works once, until this time tomorrow: ${code}`) },
      delete: { use: 'delete <name>', text: 'Deletes an account for good.', needs: 'delete', run: async (_, [name]) => {
        const p = await this.find(name);
        this.answer = async line => (line.toLowerCase() === p.name.toLowerCase() ? (await this.ask('POST', '/admin/players', { id: p.id, what: 'delete' }), [`${p.name} was deleted.`]) : ['Nothing was deleted.']);
        return [`This deletes ${p.name} and everything saved for them. It can’t be undone.`, 'Type the name again to go on, or anything else to stop.'];
      } },
      appoint: { use: 'appoint <name>', text: 'Makes a player an admin.', needs: 'appoint', run: act('appoint', name => `${name} is an admin now.`) },
      dismiss: { use: 'dismiss <name>', text: 'Makes an admin a player again.', needs: 'admins', run: act('dismiss', name => `${name} is a player again.`) },
      allow: { use: 'allow <name> <right> [more rights]', text: `Lets an admin do more. Rights: ${RIGHT_IDS.join(', ')}, or all.`, needs: 'admins', run: change('allow') },
      deny: { use: 'deny <name> <right> [more rights]', text: `Takes rights from an admin. Rights: ${RIGHT_IDS.join(', ')}, or all.`, needs: 'admins', run: change('deny') },
      notice: { use: 'notice', text: 'Shows the notice on the title screen.', needs: 'notice', run: async () => [(await this.ask('GET', '/admin/about')).notice || 'There is no notice.'] },
      post: { use: 'post <text>', text: 'Puts a notice on the title screen.', needs: 'notice', run: async rest => { if (!rest) throw new Stop('Say what the notice is. To take it down, type unpost.'); return [`Posted: ${(await this.ask('PUT', '/admin/notice', { text: rest })).text}`]; } },
      unpost: { use: 'unpost', text: 'Takes the notice down.', needs: 'notice', run: async () => { await this.ask('PUT', '/admin/notice', { text: '' }); return ['The notice is gone within a minute or two.']; } },
      totals: { use: 'totals', text: 'Counts the accounts.', needs: 'log', run: async () => { const { totals: t } = await this.ask('GET', '/admin/about'); return [`Accounts: ${t.players}. Here this week: ${t.week}. New this week: ${t.new}. Blocked: ${t.blocked}. Admins: ${t.admins}.`]; } },
      log: { use: 'log [how many]', text: 'Shows what admins did, the latest first.', needs: 'log', run: async (_, [n]) => { const { log } = await this.ask('GET', '/admin/about'); return log.length ? log.slice(0, Math.max(1, Number(n) || 10)).map(told) : ['Nothing yet.']; } },
      characters: { use: 'characters', text: 'Lists the special characters.', needs: 'characters', run: async () => {
        const { admins, characters } = await this.specials();
        return characters.length ? characters.map(c => `${c.character}: ${admins.find(a => a.id === c.account)?.name ?? 'nobody'}. ${TUNABLE.map(t => `${t} ×${c.tuning[t]}`).join(', ')}`) : ['There are no special characters yet.'];
      } },
      give: { use: 'give <character> <name>', text: 'Gives a special character to an admin.', needs: 'characters', run: async (_, [character, name]) => { const c = await this.special(character), p = await this.find(name); await this.ask('PUT', '/admin/characters', { ...c, account: p.id }); return [`${named(c.character)} belongs to ${p.name} now.`]; } },
      take: { use: 'take <character>', text: 'Takes a special character back.', needs: 'characters', run: async (_, [character]) => { const c = await this.special(character); await this.ask('PUT', '/admin/characters', { ...c, account: null }); return [`${named(c.character)} belongs to nobody now.`]; } },
      tune: { use: `tune <character> <${TUNABLE.join('|')}> <number>`, text: `Changes how strong a special character is, from ${TUNING_RANGE[0]} to ${TUNING_RANGE[1]}. 1 is how they were made.`, needs: 'characters', run: async (_, [character, what = '', number]) => {
        const c = await this.special(character), key = TUNABLE.find(t => t === what.toLowerCase()), value = Number(number);
        if (!key || !number || !(value >= TUNING_RANGE[0] && value <= TUNING_RANGE[1])) throw new Stop(`Use: ${this.commands.tune.use}, with a number from ${TUNING_RANGE[0]} to ${TUNING_RANGE[1]}.`);
        await this.ask('PUT', '/admin/characters', { ...c, tuning: { ...c.tuning, [key]: value } });
        return [`${named(c.character)}: ${key} ×${value}. It counts from their next game.`];
      } },
    };
  }

  /** Runs one line and gives what to show. */
  async run(line: string): Promise<string[]> {
    const typed = line.trim(), { answer } = this, [word = '', ...words] = typed.split(/\s+/), name = word.toLowerCase();
    this.answer = null;
    try {
      if (answer) return await answer(typed);
      if (!typed) return [];
      const command = this.command(name);
      if (!command) return [`There is no command “${word}”. Type help to see them all.`];
      if (!this.may(command)) return ['Your admin rights don’t include that. Type rights to see what you may do.'];
      return await command.run(typed.slice(word.length).trim(), words);
    } catch (e) {
      if (e instanceof Stop) return [e.message];
      throw e;
    }
  }

  private get can() { return this.account.kept?.can ?? []; }
  private may({ needs }: Command) { return !needs || this.can.includes(needs); }
  /** A command, or nothing if there is none or if this admin shouldn't hear of it. */
  private command(name: string): Command | null {
    const c = Object.hasOwn(this.commands, name) ? this.commands[name] : null;
    return c && (this.may(c) || c.needs! in RIGHTS) ? c : null;
  }

  private async ask(method: string, path: string, body?: unknown): Promise<any> {
    const answer = await this.account.ask(method, path, body), trouble = this.account.checked(answer);
    if (trouble) throw new Stop(trouble);
    return answer.data;
  }

  private async find(name?: string): Promise<Found> {
    if (!name) throw new Stop('Say whose name.');
    const [found] = (await this.ask('GET', `/admin/players?everyone&name=${encodeURIComponent(name)}`)).players;
    if (!found) throw new Stop(`Nobody is called ${name}. To search, type players and part of the name.`);
    return found;
  }

  private async list(query: string): Promise<string[]> {
    const { players, more } = await this.ask('GET', `/admin/players?everyone&${query}`) as { players: Found[]; more: boolean };
    if (!players.length) return ['Nobody by that name.'];
    return [...players.map(p => `${p.name}${p.you ? ' (you)' : ''}: ${p.admin ? 'admin' : 'player'}${p.blocked ? ', blocked' : ''}, last on ${DATE.format(new Date(p.seen))}${p.admin && p.rights ? `. Rights: ${listed(p.rights)}` : ''}`), ...(more ? ['There are more. Type part of a name after players.'] : [])];
  }

  private async rights(name?: string): Promise<string[]> {
    await this.account.refresh(); // they may have changed since the page was opened
    if (name && this.can.includes('admins')) { const p = await this.find(name); return [p.admin ? `${p.name} may: ${listed(p.rights ?? [])}.` : `${p.name} is a player, so they have no rights.`]; }
    return RIGHT_IDS.map(r => `${this.can.includes(r) ? 'yes' : 'no '}  ${r}: ${RIGHTS[r]}`);
  }

  private help(name?: string): string[] {
    const one = name ? this.command(name.toLowerCase()) : null;
    if (name) return one ? [`${one.use}`, one.text] : [`There is no command “${name}”.`];
    return [...Object.values(this.commands).filter(c => this.may(c)).map(c => `${c.use}\n    ${c.text}`), 'clear\n    Empties this window.', 'The up and down keys bring back what you typed.'];
  }

  private async specials(): Promise<{ admins: { id: string; name: string }[]; characters: Special[] }> { return this.ask('GET', '/admin/characters'); }
  private async special(name = ''): Promise<Special> {
    const { characters } = await this.specials(), found = characters.find(c => [c.character, named(c.character).toLowerCase()].includes(name.toLowerCase()));
    if (!found) throw new Stop(characters.length ? `There is no special character called “${name}”. There are: ${characters.map(c => c.character).join(', ')}.` : 'There are no special characters yet.');
    return found;
  }
}
