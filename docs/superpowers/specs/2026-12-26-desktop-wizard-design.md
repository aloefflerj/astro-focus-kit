# Desktop wizard: design

Date: 2026-12-26
Status: approved by Anderson in chat

## What it is

The wizard from `pixel-wizard` walks on the desktop (Windows and Xubuntu) and shows what Astro has for
today. Four parts, one pull request each:

1. **Astro's wizard**: sign-in, Today, "Write it down" and reminders. This pull request.
2. **Project launcher** and "What's next?".
3. **Open from the iPhone**, on one chosen Windows computer.
4. **Focus that blocks sites**, which changes the Chrome extension.

## Approaches

- **Move pixel-wizard's Python body here and connect it to Astro (chosen).** Walking, bubble, tray and
  starting with the computer already work. The study share and the streak exist in two languages, so both
  run the same cases from `shared/test-cases/`.
- Rewrite with web technology: shares the code, but is heavier and solves the desktop part again.
- Python body with a TypeScript process beside it: nothing repeated, but two programs to keep in step.

## Part 1

- **Click him**: a bubble with today's tasks and routines to tick, study targets, and a box that saves to
  the inbox. Right click or the tray icon: a menu.
- **Reminders**: when the time of a routine for today passes and it isn't done, he says so once, with
  "Done!" and "In 15 min".
- **He hides** while the window in use fills the screen he is on. Reminders wait until then.
- **Data** is read when he starts, when he is clicked, and every 5 minutes. Nothing is saved offline: if
  saving fails he says so.
- **Left out**: quests, XP, achievements, party, break and bedtime messages. `pixel-wizard` isn't changed.

## Part 2

- **Projects**, from Today or the menu: Astro's projects, with their next step. **Open** starts everything on
  the project's list; what fails is named and the rest still opens.
- **The list** has VS Code folders, apps (with a file or not), files and links. It is only in
  `projects.json` on that computer, for each account.
- **One project is open at a time**, also after restarting him. Opening another first asks about this one.
- **Stop** asks "What's next?". The answer becomes the next step, and the old one the last thing done, as on
  the website. "Same step" changes nothing in Astro. He doesn't close the apps.

## Part 3

- A menu option makes one Windows computer the chosen one. The website then has a button on each project.
- `users/{uid}/remote/computer` holds the project asked for and the answer. The wizard reads it every 15
  seconds, about 12% of the free daily reads, only while the option is on.
- A request opens once, and never after 2 minutes.

## Part 4

- **Focus** for 25 or 50 minutes writes `focusUntil` in the profile and ends a running break. Stopping
  clears it. He stands still meanwhile; reminders still come.
- **The extension** blocks the listed sites until then, whatever the tasks. A break with a reason still works.
- The wizard can't tell Chrome, so the extension reads the profile again when a listed site is visited (at
  most every 15 seconds) and once a minute while one is open. Other pages never cause a read.

## Connecting

1. The wizard listens on a random port of `127.0.0.1` and opens `/connect?port=…&state=…` on the website.
2. After signing in, the user presses "Connect the wizard".
3. The page posts the Firebase refresh token to that port. The wizard only accepts it with its own random
   `state`, once, within 10 minutes.

The page only ever sends to `127.0.0.1`. The token is encrypted for the Windows user (DPAPI), or in a file
only the user can read on Linux. The wizard has the same access as the website, limited by the Firestore
rules. It never sees the password.

## Security rule for the next parts

Apps, commands and folders stay on each computer. Firestore only says which project to open.
