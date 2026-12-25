# Accounts, admins and full screen

## What was asked

“Create the login system and admin privileges, and full screen mode. Use Neon for saving required data.” Then, asked about the open points:

- Players sign in with a **username and password**. No email address.
- Admins can **manage players, appoint admins, post a notice, and see totals and a log**. They play the game like everyone else.
- **Each admin gets a special character** that only they can play. This work builds the lock. The characters come next.
- Special characters are fair for now. **One super admin**, the user, can change their powers. **That role stays hidden.**
- An account keeps **what the game saves today**. Graphics quality and touch controls stay on each device.
- **Everything works without an account**, and while the login or the database is down.

Not part of it: email, Google sign-in, fight results, a leaderboard, the special characters themselves.

## Approaches

| | What it gives | What it costs |
|---|---|---|
| **A small API of our own on Vercel (chosen)** | Same address as the game, so the session is a first-party cookie that no script can read. One thing to set up: the database address. Goes live with the game | We look after the password code ourselves |
| Neon’s own login | Neon keeps the passwords, and sends reset emails | Its cookie belongs to Neon’s address, which Safari drops, so it needs a relay on our side anyway. Needs an email service and Google keys to go live, and it is built around email addresses |
| In the match server on Cloudflare | One server | Another address, so the same cookie problem. The free plan gives 10 ms of computing for each request, and hashing one password properly takes far longer |

## How it works

- `api/index.ts` is one Vercel function. It hands every `/api/…` request to `accounts/app.ts`, which has a table of routes, each with the right it needs. It is plain `Request` to `Response`, so the tests run the same code against a real Postgres inside the test (PGlite).
- **Passwords** are hashed with scrypt (N 2¹⁵, r 8, p 3) and a salt each. **Sessions** are 256 random bits in an `HttpOnly`, `Secure`, `SameSite=Strict` cookie, and the database holds only their hash. They last 90 days from the last visit.
- **A forgotten password** is replaced with the recovery code shown at sign-up, or with a code from an admin that works once, for a day. Either one signs out every device.
- **Attempts are counted** in the database, for each name and for each address of the internet. The address is kept only as a keyed hash, and only until its count runs out.
- **Rights are read from the database for every request.** What an admin may do to whom is part of the SQL statement that does it, together with its line in the log.

### Roles

| | Player | Admin | Super admin |
|---|---|---|---|
| Play, keep progress, change or delete the own account | ✓ | ✓ | ✓ (but not delete it) |
| Find players, block, sign out, give a reset code, delete, appoint as admin | | players only | everyone but themselves |
| Notice, totals, log | | ✓ | ✓ |
| Take admin rights away, give out special characters and change them | | | ✓ |

The website can’t make a super admin. A command on the user’s computer does, once. The role never goes to another account, and an index in the database allows only one. For everyone else that account isn’t there: it is left out of lists, searches and totals, an admin who tries to change it anyway is told that there is no such player, what the super admin did is left out of the log they see, and the addresses only the super admin may use answer “not found”.

### Rights and the terminal

Asked for later: a terminal in the game, where the super admin switches each right of each admin on or off, and admins only use their own. The rights are a list in the table `accounts`, and each action checks its right inside its own SQL statement. An admin who appoints another hands on their own rights at most, or a right that was taken away could come back through a second account. The terminal (`src/ui/terminal.ts`) only turns words into the same requests as the pages. To an ordinary admin, a command of the super admin is one that doesn't exist.

### Special characters

`SPECIAL` in `src/game/specials.ts` names them, and is empty until the first is made. The table `specials` says whose each is and how it is tuned (health, speed, strength, mana, mana returned; from half to double). To play one with friends, the game asks the API for a pass that works once, for two minutes. The match server trades the pass for the character and its numbers, and turns away anyone without a good one. Alone, the browser runs the whole game, so there the lock can only be a menu.

### Progress

Everything is still written to the browser first, so nothing waits for the network. Each account has its own place in the browser’s storage, beside the guest’s. On signing in, the guest’s progress moves into the account: found spells are put together, the faster lantern run wins, and the account’s character and settings win if it has any. Changes are sent shortly after, and again later if that fails.

### Full screen

A button on the title and pause screens, and a setting. Where the browser can hand Esc to the game (Chrome, Edge), Esc opens the menu and full screen stays, and holding Esc leaves it. Elsewhere Esc leaves both, and **Resume** goes back to full screen. An iPhone has no full screen for web pages, so there the setting says how to add the game to the Home Screen.
