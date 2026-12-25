import type { Account } from '../online/account';
import { el } from './dom';

/** The part of the menus that these pages need. */
export interface Host {
  panel(heading: string, ...children: (Node | string | null | false)[]): HTMLElement;
  /** Opens a page that leads back to the one it was opened from. */
  sub(name: 'account' | 'admin', screen: HTMLElement): void;
  back(): void;
  title(): void;
}

export const button = (text: string, act: () => void, main = false) => el('button', { type: 'button', class: main ? 'main' : '', onclick: act }, text);
export const row = (...children: (Node | false)[]) => el('div', { class: 'row' }, ...children);

/** One line of a form. */
export function field(label: string, id: string, o: Record<string, string | number> = {}): { line: HTMLElement; input: HTMLInputElement } {
  const input = el('input', { type: 'text', id, required: true, autocapitalize: 'none', spellcheck: 'false', ...o });
  return { line: el('div', { class: 'setting' }, el('label', { for: id }, label), input), input };
}

/** Signing in, making an account and looking after it. */
export class AccountMenu {
  private readonly state = el('p', { 'data-testid': 'account-state' });

  constructor(private readonly account: Account, private readonly host: Host) {}

  /** Keeps what the account page says up to date. */
  refresh(): void {
    const { live, kept } = this.account;
    this.state.textContent = !live ? 'Your account can’t be reached right now. Your progress is kept in this browser, and is sent later.' : kept?.unsent ? 'Your latest progress is being saved.' : 'Your progress is saved with your account.';
  }

  /** The page for whoever is here: signing in, or their account. */
  open(): void { if (this.account.kept && !this.account.ended) this.own(); else this.signIn(); }

  /** A form that says what went wrong, and can't be sent twice. */
  private form(heading: string, about: (Node | string)[], fields: { line: HTMLElement; input: HTMLInputElement }[], label: string, send: () => Promise<string | null>, ...more: Node[]): void {
    const status = el('p', { role: 'status' }), go = el('button', { type: 'submit', class: 'main' }, label);
    const form = el('form', { onsubmit: async e => {
      e.preventDefault();
      if (go.disabled) return;
      go.disabled = true;
      status.textContent = 'One moment…';
      const trouble = await send();
      go.disabled = false;
      if (!form.isConnected) return; // it led somewhere else
      status.textContent = trouble ?? '';
    } }, ...fields.map(f => f.line), status, row(go, ...more as HTMLElement[]));
    this.host.sub('account', this.host.panel(heading, ...about.map(a => (typeof a === 'string' ? el('p', {}, a) : a)), form));
    (fields.find(f => !f.input.value)?.input ?? go).focus();
  }

  private name() { return field('Name', 'account-name', { autocomplete: 'username', maxlength: 14, value: this.account.kept?.name ?? '' }); }
  private password(label: string, id: string, fresh: boolean) { return field(label, id, { type: 'password', autocomplete: fresh ? 'new-password' : 'current-password', maxlength: 200, ...(fresh && { minlength: 8 }) }); }

  signIn(): void {
    const { account, host } = this, name = this.name(), password = this.password('Password', 'account-password', false);
    this.form('Sign in', [account.ended ? 'You were signed out. Your progress is still in this browser, and goes to your account when you sign in again.' : 'With an account, your spells, wizard and settings are there on every device. You can play without one.'],
      [name, password], 'Sign in', async () => { const trouble = await account.signIn(name.input.value, password.input.value); if (!trouble) host.title(); return trouble; },
      button('Make an account', () => this.signUp()), button('Forgot password', () => this.recover()), account.ended ? button('Play as a guest', () => void account.signOut().then(() => host.title())) : button('Back', () => host.title()));
  }

  private signUp(): void {
    const { account, host } = this, name = field('Name', 'account-name', { autocomplete: 'username', maxlength: 14, minlength: 3 }), password = this.password('Password', 'account-password', true);
    this.form('Make an account', ['Your name can have 3 to 14 letters, numbers, _ and -. Your password needs at least 8 characters.', 'The game keeps your name, your progress and a scrambled form of your password that nobody can read. It doesn’t ask for your email.'],
      [name, password], 'Make the account', async () => this.code(await account.signUp(name.input.value, password.input.value)), button('Back', () => host.title()));
  }

  private recover(): void {
    const { account, host } = this, name = this.name(), code = field('Recovery code', 'account-code', { class: 'code', autocomplete: 'off', maxlength: 24 }), password = this.password('New password', 'account-password', true);
    this.form('Set a new password', ['Use the recovery code you wrote down when you made your account. Lost it? An admin can give you another.'],
      [name, code, password], 'Set the password', async () => this.code(await account.recover(name.input.value, code.input.value, password.input.value)), button('Back', () => host.title()));
  }

  /** Shows a new recovery code, which is seen only once. Hands on what went wrong, if there is none. */
  private code(result: { code: string } | string): string | null {
    if (typeof result === 'string') return result;
    const { code } = result, copy = button('Copy', async () => { try { await navigator.clipboard.writeText(code); copy.textContent = 'Copied'; } catch { copy.textContent = 'Select it to copy'; } });
    this.host.title(); // so that Esc doesn't lead back to the form
    this.host.sub('account', this.host.panel('Your recovery code',
      el('p', {}, 'Write this down and keep it safe. It is the only way to set a new password by yourself, and it is shown only now.'),
      el('div', { class: 'invite' }, el('strong', { class: 'code long', 'data-testid': 'recovery-code' }, code), copy),
      row(button('I’ve written it down', () => this.host.title(), true))));
    return null;
  }

  /** Someone's own account. */
  private own(): void {
    const { account, host } = this, { kept } = account, status = el('p', { role: 'status' });
    this.refresh();
    const out = async (everywhere: boolean) => { status.textContent = 'Signing out…'; const trouble = await account.signOut(everywhere); if (trouble) status.textContent = trouble; else host.title(); };
    host.sub('account', host.panel(kept!.name,
      this.state,
      kept!.admin && el('p', {}, kept!.specials.length ? 'You are an admin, with a character of your own.' : 'You are an admin.'),
      row(kept!.admin && button('Admin page', () => this.admin(status), true), button('Sign out', () => void out(false), !kept!.admin), button('Sign out everywhere', () => void out(true))),
      row(button('Change password', () => this.change()), button('New recovery code', () => this.renew()), button('Delete account', () => this.leave())),
      status, row(button('Close', () => host.back()))));
  }

  /** The admin page is only fetched for those who can use it. */
  private admin(status: HTMLElement) {
    import('./admin-menu').then(({ AdminMenu }) => new AdminMenu(this.account, this.host).open()).catch(() => { status.textContent = 'The admin page couldn’t load. Check your connection and try again.'; });
  }

  private change(): void {
    const { account } = this, now = this.password('Password now', 'account-now', false), password = this.password('New password', 'account-password', true);
    this.form('Change password', ['This also signs you out on every other device.'], [now, password], 'Change it', async () => { const trouble = await account.changePassword(now.input.value, password.input.value); if (!trouble) this.host.back(); return trouble; }, button('Back', () => this.host.back()));
  }

  private renew(): void {
    const now = this.password('Password', 'account-now', false);
    this.form('New recovery code', ['The old code stops working.'], [now], 'Make a code', async () => this.code(await this.account.newCode(now.input.value)), button('Back', () => this.host.back()));
  }

  private leave(): void {
    const now = this.password('Password', 'account-now', false);
    this.form('Delete your account', ['Your name, password and saved progress are deleted for good. The progress in this browser stays here.'], [now], 'Delete it for good', async () => { const trouble = await this.account.leave(now.input.value); if (!trouble) this.host.title(); return trouble; }, button('Keep it', () => this.host.back()));
  }
}
