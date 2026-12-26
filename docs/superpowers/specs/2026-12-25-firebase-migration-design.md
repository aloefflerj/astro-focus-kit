# Firebase migration: design

Date: 2026-12-25
Status: approved

Items marked **(call)** were proposed by Claude, not requested by Anderson.

## Why

The MongoDB database has expired, and the Render server takes too long to start. Production is
already down. The app should run on Firebase's free (Spark) plan with no server to wake up or
maintain.

## Goals

- The web app and Chrome extension work again, on the Spark plan.
- No server. Both apps talk directly to Firebase Auth and Firestore.
- A push to `main` tests and deploys everything.
- Google login can be added later without restructuring accounts or data.

## Non-goals

- Migrating old data. Everyone registers again.
- Google login itself.
- Redesigning screens or adding features.

## Must not happen

- Needing a paid plan or a billing account.
- One user being able to read or change another user's data.
- The extension using up the daily quota (50,000 reads, 20,000 writes) through normal browsing.

## Approaches considered

| Approach | Trade-off | Result |
|---|---|---|
| A. One repo: web, extension, shared data code, rules | More moving up front; data code written once, one deploy | **Picked by Anderson** |
| B. Separate repos | Less moving; duplicated data code, coordinated deploys | Rejected |
| Keep Express on another host | Still a server to maintain, possibly slow starts | Ruled out |
| Express on Cloud Functions | Deploying functions requires the paid Blaze plan | Ruled out |

## Repo layout

The existing `astro-focus-kit` repo becomes an npm workspaces monorepo:

```
web/         React app, from client/
extension/   Chrome extension, from chrome-extension/
shared/      types, Firestore access, blocking and date logic
firebase/    Firestore rules and their tests
.github/workflows/
```

- `client` and `chrome-extension` are imported from `main` with their git history.
- The extension's unmerged `dev` commit (login sync) is not imported: this design replaces it.
- `server` and `env` are not imported. The old repos get archived on GitHub, not deleted.

## Stack

- Kept: React 18, TypeScript, Vite, Sass modules, React Router, TanStack Query, Recharts, moment.
- Added: Firebase Auth, Firestore, Firebase Hosting, Firebase emulators for local work and tests.
- Removed: Express, Mongoose, custom JWTs, axios, Docker setup.
- **(call)** Update Vite and TypeScript to current versions, and use Vitest for all tests.
- **(call)** Drop the extension's unused boilerplate: devtools, panel, newtab and options pages, the
  demo component and the custom reload server. Development uses a Vite watch build.
- Firestore is accessed through `firebase/firestore/lite` in both apps. It does one-off reads and
  writes, which is all the app needs, and it suits an extension worker that Chrome keeps stopping.

## Data

```
users/{uid}
  name                    string
  sites                   map of siteId -> url
  procrastinationMinutes  number, 1-59
  procrastinatingUntil    timestamp or null

users/{uid}/tasks/{taskId}
  title, description, type, status, urgent, important, order
  day                     "YYYY-MM-DD", the user's local date
  conclusionDate          timestamp or null

users/{uid}/reasons/{reasonId}
  content, siteId, siteUrl, createdAt
```

- One read of the user document gives the extension its sites and timer state.
- `day` replaces a full date-time, which avoids time zone errors. "Today" is the browser's local
  date; the old server always used São Paulo time.
- `procrastinatingUntil` replaces the `sessions` collection and the lookup of the last block.
- **(call)** `blocks` is dropped. It was only used to work out the timer; no screen shows it.
- **(call)** Deleting a task really deletes it. Deleted tasks are not visible anywhere today.
- Reordering writes all affected tasks in one batch.
- The 50 quotes from `server/src/clients/quotes.json` ship inside the web app.

### Security rules

- A signed-in user can access only documents under their own `users/{uid}`.
- Rules check field names, types, allowed values and text lengths on every write.
- Everything else is denied.

## Accounts

- Email and password through Firebase Auth. The register form keeps its password checks.
- After any sign-in, the app creates the user document if it is missing, with the 13 default sites: the
  original 11 plus `x.com` and `twitch.tv`, requested by Anderson.
  This repairs an interrupted registration, and will cover first-time Google users later.
- **(call)** New accounts get a 20-minute procrastination timer. Today the settings screen starts at
  2 minutes, but blocking ignores it and uses a build-time value (20 in the example config).
- **Needs confirmation:** the website and extension have separate sign-ins, once each. Today they
  share one. Signing out of one does not sign out of the other. The popup shows which account it uses.

## Extension behaviour

Blocking moves from a script injected into every page to the background worker:

1. When a tab's address changes, the worker compares it with a locally stored copy of the user's
   sites, today's tasks and `procrastinatingUntil`.
2. If the site is listed, a task for today is unfinished and no procrastination time is left, the tab
   goes to `/block/{siteId}` on the web app.
3. Pages not on the list never cause a Firestore read.

Keeping the local copy current:

- The web app announces changes to tasks, sites, timer or procrastination state. A small script that
  runs only on the web app's own address passes this on, and the worker reloads its data.
- On a visit to a listed site, a copy older than 5 minutes, or from a previous day, is reloaded in
  the background and the tab is checked again.
- Opening the popup and signing in also reload it. Signing out clears it and stops blocking.
- If a reload fails, the last copy is used. A copy from a previous day never blocks.

"I want to go anyway" saves the reason and sets `procrastinatingUntil` in one batch. The page waits
for the worker to confirm it has reloaded, for up to 2 seconds, before returning to the site. When
time runs out, a Chrome alarm re-checks open tabs and blocks any that are on a listed site.

Changes from today:

- The timer the user sets is the one that is enforced.
- **(call)** Sites match by address, including subdomains. Today any link that merely contains
  "youtube.com", such as a search for it, is blocked. Empty entries are rejected.
- An empty site list still falls back to the default list, as today.
- The extension no longer needs to run code on every website.

## Errors

- Failed saves show a message and leave the user's input in place. The board reloads its saved state
  if a reorder fails.
- Expired sign-ins return the user to the login screen.

## Deploy

On pull requests: lint, type-check, unit tests, rules tests against the emulator, and builds.

On push to `main`, after the same checks pass:

1. Deploy Firestore rules and the web app to Firebase.
2. If `extension/` or `shared/` changed, build the extension, give it an automatically increasing
   version number, and submit it to the Chrome Web Store.

- Google still reviews each extension update before users receive it.
- A Web Store failure is reported but does not undo or block the web deploy.
- Deploy credentials live in GitHub, never in the repo. Prefer keyless sign-in to Google Cloud over a
  stored service account key.
- The extension step stays off until its credentials exist, so the web app can ship first.

## Testing

- Unit tests: site matching, the blocking decision, dates, reordering, timer expiry.
- Rules tests: own data allowed; other users, signed-out visitors and malformed data denied.
- Data access tests against the emulator.
- Manual run before release: register, sign in to both apps, add a task, get blocked, go anyway,
  time out, get blocked again, finish the task, get through.

## Order of work

1. Monorepo with imported history, building as before.
2. Shared data code, rules and tests.
3. Web app on Firebase.
4. Extension on Firebase.
5. Deploy workflows.
6. README and CLAUDE.md, then retire the old services.

## What Anderson needs to do

- Create the Firebase project on the Spark plan, turn on email/password sign-in and create the
  Firestore database. Suggested location: São Paulo (`southamerica-east1`); it can't be changed later.
- Confirm access to the Chrome Web Store account that owns the extension, and set up its API access.
- After release: switch off Render and Vercel, and archive the old repos.

## Google login later

The web app adds Google as a sign-in method. The extension also needs an offscreen page and its ID
added to Firebase's authorised domains. The data and rules stay the same.

## Left to the builder

File structure inside each package, exact dependency versions, message wording and rule limits.
