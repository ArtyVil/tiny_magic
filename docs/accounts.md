# Accounts, admins and full screen

Players can make an account with a name and a password. Their progress is then kept in a [Neon](https://neon.tech) database and follows them to any device. Everything also works without an account, and while accounts can't be reached.

Why it is built this way is in [the design](superpowers/specs/2026-12-25-accounts-design.md).

## Try it on this computer

You need no Neon project for this. In one terminal:

```
npm run accounts
```

And in another, `npm run dev`. The accounts are kept in the folder `.accounts`, which git ignores. Delete the folder to start again. This command never uses the live database.

To try the admin pages, make an account in the game, stop `npm run accounts`, run `npm run accounts:super -- YourName`, and start it again. Do this before you set up Neon below: once `.env.local` has an address, that command changes the live database.

## Set up Neon

Do these in order. It takes about ten minutes.

1. **Make the database.** Sign in at [console.neon.tech](https://console.neon.tech) and create a project. Choose the region **AWS US East 1 (N. Virginia)**, because Vercel runs the accounts there unless you changed it.
2. **Copy its address.** On the project's page choose **Connect**, leave **Connection pooling** on, and copy the connection string. It starts with `postgresql://`. Anyone who has it can read and change everything, so treat it like a password. Don't put it in a chat, a commit or any file other than the next one.
3. **Put it on this computer.** Make a file called `.env.local` in the project's folder with this one line. Git ignores the file.

   ```
   DATABASE_URL="postgresql://…"
   ```

4. **Make the tables.**

   ```
   npm run accounts:migrate
   ```

   It should say `Done in the database at ep-….neon.tech:` and the names of the files. If it names the folder `.accounts` instead, it didn't find the address.
5. **Give the address to Vercel.** Open the game's project on Vercel, then **Settings**, **Environment Variables**. Add the name `DATABASE_URL` with the same address as its value, for **Production** only, and mark it as sensitive.
6. **Publish the game.** Vercel uses the new value only from the next deployment.
7. **Check it.** Open `https://tiny-magic-ashen.vercel.app/api/notice`. It should show `{"text":""}`.

   | You see | What it means |
   |---|---|
   | `Accounts aren’t set up.` | `DATABASE_URL` is missing for Production, or the game wasn't published after it was added |
   | `Accounts can’t be reached right now.` | The address is wrong, or step 4 wasn't done. The project's logs on Vercel say which |
   | A "not found" page | The address `/api` doesn't reach the function. Look at `rewrites` in `vercel.json` |

## Make the first admin

1. Open the published game, choose **Sign in**, then **Make an account**. Write down the recovery code.
2. On this computer, with the live address in `.env.local`:

   ```
   npm run accounts:super -- YourName
   ```

3. Reload the game. Your account page now has **Admin page**.

This is the only way to become the super admin, and it works once. After that the role can't go to any other account, neither in the game nor with this command, and the account can't be deleted, blocked or changed by any admin.

**If you lose both your password and your recovery code,** run the same command with your own name again. It then gives you a code for **Forgot password** that works once, for a day.

## Who may do what

| | Player | Admin | Super admin |
|---|---|---|---|
| Play, keep progress, change the own password | ✓ | ✓ | ✓ |
| Block, sign out, delete or appoint players, and give them a reset code | | what they are allowed | ✓ |
| Do the same to admins, take their admin rights away, and decide what each admin may do | | | ✓ |
| Post a notice, see totals and the log | | what they are allowed | ✓ |
| Give special characters to admins and change their powers | | | ✓ |

The server checks this for every request, whatever the page shows. The game never tells anyone but the super admin that the role exists. That account is in no list, count or log that others can see, and to other admins there is nobody by that name. Only the super admin's own terminal lists it. **Play with friends** doesn't fill in its name either. The code and this page are public on GitHub, though, so anyone who reads them can learn that there is such a role. They can't learn who has it.

**A player forgot their password and lost their code:** open **Admin page**, find them, and choose **Make a reset code**. It works once, for a day. Make sure first that you are talking to the right person.

## The terminal

**Admin page** has a **Terminal** tab, where everything can be typed. The server checks each command just as it checks the buttons. Type `help` to see the commands you may use. The up and down keys bring back what you typed.

What each admin may do is six rights. An admin whom the super admin appoints starts with all of them, and one whom another admin appoints gets at most what that admin has.

| Right | What it allows |
|---|---|
| `block` | Block players, let them back in and sign them out |
| `reset` | Make reset codes |
| `delete` | Delete players. Only the super admin can delete another admin |
| `appoint` | Make players admins |
| `notice` | Post notices and take them down |
| `log` | See the totals and the log |

Only the super admin has these commands. For everyone else the terminal says that there is no such command:

| Command | What it does |
|---|---|
| `deny Bob delete log` | Takes these rights from Bob, at once |
| `allow Bob delete`, `allow Bob all` | Gives them back |
| `rights Bob`, `admins` | Shows what Bob, or every admin, may do |
| `dismiss Bob` | Makes Bob a player again |
| `characters`, `give wick Bob`, `take wick` | Shows the special characters, gives one to an admin and takes it back |
| `tune wick health 1.5` | Changes how strong a special character is |

Everyone else's commands depend on their rights: `players`, `admins`, `show`, `rights`, `block`, `unblock`, `signout`, `reset`, `delete`, `appoint`, `notice`, `post`, `unpost`, `totals`, `log` and `clear`. `delete` asks for the name again before it does anything.

## Special characters

A special character belongs to one admin, and nobody else can play it. There are none yet, so the **Characters** tab stays empty until the first is made. To add one:

1. Build it like the other four, and put its id **last** in `CHARACTER_IDS` in `src/spells.ts`. The order decides the number of each build.
2. Put the same id in `SPECIAL` in `src/game/specials.ts`: `new Set<string>(['the-id'])`.
3. Check its strength with `npm run balance`. It should be as strong as the other four.
4. Publish the game **and** the match server (see the README). An old match server doesn't know the character.
5. On the admin page, under **Characters**, choose who it belongs to. Health, speed, spell strength, mana and mana returned can go from half to double. A change counts in the next game with friends, and when that admin next opens the game. `×1` is how it was made.

With friends, the match server asks the game's site whether the character really belongs to the player, so nobody can cheat there. The address it asks is `ACCOUNTS` in `server/wrangler.jsonc`: change it if the game moves. Someone who plays alone runs the whole game in their own browser, so there the lock is only a menu that a skilled person could get around. It affects nobody else.

## How it is kept safe

- **Passwords** are hashed with scrypt, which is slow on purpose, and a salt for each. Nobody can read them, admins included.
- **Staying signed in** uses a random token in a cookie that no script can read and that is never sent from other sites. The database has only its hash. It ends 90 days after the last visit. A new password signs out every other device.
- **Guessing** is limited to 8 tries for a name from one connection in 15 minutes, 40 for all names from one connection, and 100 an hour for one name from everywhere. One connection can make 10 accounts an hour.
- **Every value** goes to the database apart from the SQL text. `npm run check` fails if the database's address or the password code ends up in the game's files.
- **If the address leaks,** reset the password of the database's role in Neon, then do steps 2, 3, 5 and 6 again.

## What is saved

The changed spells you found, how often each spell has worked (for the rapid cast), your character and elements, your best lantern run, and your settings. Graphics quality and touch controls stay on each device. The game writes to the browser first and sends it a moment later, so it never waits. The first time you sign in, what you did as a guest moves into the account: found spells and casts are added together and the faster run wins.

## Full screen

**Full screen** is on the title and pause screens, and in **Settings**.

- **Chrome and Edge:** Esc opens the menu and full screen stays. Hold Esc to leave it.
- **Firefox and Safari:** Esc leaves full screen and opens the menu. **Resume** goes back to both.
- **iPhone:** web pages can't fill the screen. In Safari choose **Share**, then **Add to Home Screen**, and start the game from there.

## Where things are

| | |
|---|---|
| `api/index.ts` | The one function on Vercel, which answers everything under `/api` |
| `accounts/app.ts` | Every address, and who may use it |
| `accounts/migrations/` | The tables. To change them, add a file with the next number, such as `004_….sql`, never edit an old one, and run `npm run accounts:migrate` before you publish |
| `src/online/account.ts` | Signing in and saving, on the game's side |
| `src/ui/account-menu.ts`, `src/ui/admin-menu.ts` | The pages |
| `src/ui/terminal.ts` | What can be typed in the terminal |
| `src/online/rights.ts` | The rights an admin can have. A new one also needs a migration that gives it to the admins there are |
| `src/ui/full-screen.ts` | Full screen |
| `tests/accounts.test.ts`, `tests/account.test.ts`, `tests/terminal.test.ts`, `tests/e2e/accounts.spec.ts`, `tests/e2e/full-screen.spec.ts` | The tests. They use a real Postgres in memory, never Neon |

Files in `accounts/` and `api/` have to end their imports in `.js`, or Vercel can't find them.
