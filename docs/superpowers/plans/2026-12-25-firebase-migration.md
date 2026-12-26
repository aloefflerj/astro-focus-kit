# Firebase Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Run Astro Focus Kit on Firebase's free plan with no server, from one repo that deploys on push to `main`.

**Architecture:** An npm workspaces monorepo. `shared/` holds pure logic and all Firestore access; the web app and the extension's background worker both use it. Firestore rules protect each user's data. The worker blocks sites from a local snapshot, and the web app tells it when data changes.

**Tech Stack:** React 18, TypeScript, Vite 8, Vitest, TanStack Query 4, Firebase JS SDK 13 (Auth, `firestore/lite`), firebase-tools 16, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-25-firebase-migration-design.md`

## Global Constraints

- Firebase Spark plan only: no Cloud Functions, no billing account.
- Node 22. Firebase packages: `firebase@^13.5`, `firebase-tools@^16`, `@firebase/rules-unit-testing@^6`.
- TypeScript: the newest version inside `typescript-eslint`'s peer range. Keep React 18 and TanStack Query 4 (screens use its `useQuery` `onSuccess`).
- Firestore only through `firebase/firestore/lite`, and only inside `shared/`. The extension imports Auth from `firebase/auth/web-extension`, only in its background worker.
- A day is a `YYYY-MM-DD` string in the browser's local time zone. In shared interfaces, instants are epoch milliseconds; in Firestore, Timestamps.
- Defaults: 20 procrastination minutes (allowed 1-59); sites youtube.com, instagram.com, facebook.com, twitter.com, x.com, linkedin.com, netflix.com, reddit.com, twitch.com, twitch.tv, pinterest.com, g1.com, globo.com.
- Snapshot goes stale after 5 minutes or when the local day changes. The web app waits at most 2 seconds for the extension.
- Do not redesign screens or reformat web files wholesale.
- Commits use the repo's prefixes (`:sparkles: feat: ...`) and end with the Claude co-author line. Invoke `after-hours-git` before any git or GitHub operation. Run git and npm inside WSL.
- Emulators use project ID `demo-astro-focus-kit`, Auth on 9099 and Firestore on 8080.

## Review Focus

1. Chrome stops the worker between events: the next visit to a listed site is still blocked, from stored state. (Task 7)
2. The network is down during a reload: today's last snapshot keeps working and nothing throws. (Task 7)
3. The user signs out while a reload is running: the late result must not bring their data back. (Task 7)
4. A signed-in user refreshes `/tasks`: they stay there, with no bounce through `/login`. (Task 5)
5. "GO" is clicked twice on the block page: one reason is saved. (Task 6)

## File Structure

```
package.json, tsconfig.base.json, eslint.config.js, .nvmrc, .gitignore
firebase.json, .firebaserc
firebase/firestore.rules, firebase/test/rules.test.ts
shared/src/
  types.ts  defaults.ts  dates.ts  sites.ts  blocking.ts  reorder.ts  messages.ts   (pure)
  firestore.ts  profile.ts  tasks.ts  reasons.ts  snapshot.ts                       (Firestore)
  index.ts
web/src/
  config/firebase.ts            app, auth and db instances
  services/extensionBridge.ts   tells the extension about changes
  data/quotes.json
extension/src/
  background/{index,controller,firebase}.ts
  content/bridge.ts
  popup/                        Login, Home, Timer
extension/{manifest.ts,vite.config.ts,vite.content.config.ts}
scripts/publish-extension.mjs
.github/workflows/{ci,deploy}.yml
```

---

### Task 1: Monorepo with imported history

**Files:**
- Create: `web/` and `extension/` (imported), root `package.json`, `tsconfig.base.json`, `eslint.config.js`, `.nvmrc` (`22`), `.gitignore`
- Modify: `web/package.json`, `extension/package.json`, their `tsconfig.json` and `vite.config.ts`
- Delete: `web/vercel.json`; in `extension/`: `.github/`, `yarn.lock`, `nodemon.json`, `jest.config.js`, `.eslintrc`, `utils/`, `test-utils/`, `src/pages/{devtools,panel,newtab,options}`, `src/pages/content/components/Demo`; both nested `package-lock.json` files

**Interfaces:**
- Produces: workspaces `@afk/web`, `@afk/extension`, `@afk/shared`, and root scripts `build`, `typecheck`, `lint`, `test`.

- [ ] **Step 1: Publish the docs branch, then import.** Only after 19:00 São Paulo, because `after-hours.sh rewrite` refuses unpushed merge commits. Run the evening publish flow for `wip/firebase-migration` first. Then, from a clean tree:

```bash
git remote add client-old https://github.com/aloefflerj/astro-focus-kit-client.git
git remote add extension-old https://github.com/aloefflerj/astro-focus-kit-chrome-extension.git
git fetch --no-tags client-old && git fetch --no-tags extension-old
git subtree add --prefix=web client-old/main
git subtree add --prefix=extension extension-old/main
git push
```

Keep both remotes until the PR is merged: they mark the old commits as already pushed, so their dates are never rewritten.

- [ ] **Step 2: Verify the history.** Run `git log --oneline client-old/main | wc -l` and the same for `extension-old/main`; expected 140 and 50. `git merge-base --is-ancestor client-old/main HEAD` exits 0, and likewise for the extension.
- [ ] **Step 3: Set up the workspaces.** Root is private with `"workspaces": ["shared", "web", "extension"]`. Add an empty `shared/src/index.ts` package that is consumed as TypeScript source. `tsconfig.base.json` uses `strict`, `moduleResolution: "bundler"`, `jsx: "react-jsx"`; the extension may keep `strict: false` until Task 8. ESLint covers all three packages; Prettier rules apply to `shared/` and `extension/` only.
- [ ] **Step 4: Update the toolchain.** Move to Vite 8, its matching React plugin, current Sass and Vitest. Remove the deleted boilerplate's plugins, inputs and dependencies. Replace `make-manifest` with a small inline Vite plugin that emits `manifest.json` into `dist`, and drop `devtools_page` and `options_page` from the manifest.
- [ ] **Step 5: Verify.** `npm install && npm run typecheck && npm run lint && npm run build` exits 0, and `web/dist/index.html` and `extension/dist/manifest.json` exist. Load `extension/dist` unpacked in Chrome: no manifest error.
- [ ] **Step 6: Commit** `:truck: chore: moves web app and extension into one repo`.

---

### Task 2: Shared pure logic

**Files:**
- Create: `shared/src/{types,defaults,dates,sites,blocking,reorder}.ts`
- Test: `shared/src/__tests__/{dates,sites,blocking,reorder}.test.ts`

**Interfaces:**
- Produces:

```ts
type TaskStatus = 'onCourse' | 'done' | 'todo'
type TaskType = 'binary' | 'timer' | 'pomodoro'
interface Task { id: string; title: string; description: string; type: TaskType; status: TaskStatus;
  urgent: boolean; important: boolean; order: number; day: string; conclusionDate: number | null }
interface Reason { id: string; content: string; siteId: string; siteUrl: string; createdAt: number }
interface Profile { name: string; sites: Record<string, string>; procrastinationMinutes: number;
  procrastinatingUntil: number | null }
interface Snapshot { day: string; fetchedAt: number; sites: Record<string, string>;
  tasksTotal: number; tasksDone: number; procrastinationMinutes: number; procrastinatingUntil: number | null }
type Decision = { action: 'allow' } | { action: 'block'; siteId: string }
interface TaskMove { id: string; day: string; order: number }

const DEFAULT_SITES: Record<string, string>          // fixed IDs: 'youtube' -> 'youtube.com', ...
const DEFAULT_PROCRASTINATION_MINUTES = 20
const SNAPSHOT_MAX_AGE_MS = 300_000
toDayKey(date: Date): string
normalizeSite(input: string): string | null
matchSite(url: string, sites: Record<string, string>): string | null
effectiveSites(sites: Record<string, string>): Record<string, string>   // defaults when empty
decide(url: string, snapshot: Snapshot | null, now: Date): Decision
isStale(snapshot: Snapshot | null, now: Date): boolean
reorder(tasks: Task[], taskId: string, toDay: string, toIndex: number): TaskMove[]
```

- [ ] **Step 1: Write the failing tests.**

```ts
// dates (run with TZ=America/Sao_Paulo set in the vitest config)
expect(toDayKey(new Date('2026-12-26T01:30:00Z'))).toBe('2026-12-25')

// sites
expect(normalizeSite(' HTTPS://www.YouTube.com/ ')).toBe('youtube.com')
expect(normalizeSite('reddit.com/r/all/')).toBe('reddit.com/r/all')
for (const bad of ['', '   ', 'youtube', 'not a site']) expect(normalizeSite(bad)).toBeNull()
const sites = { yt: 'youtube.com', ra: 'reddit.com/r/all' }
expect(matchSite('https://m.youtube.com/watch?v=1', sites)).toBe('yt')
expect(matchSite('https://google.com/search?q=youtube.com', sites)).toBeNull()
expect(matchSite('https://notyoutube.com', sites)).toBeNull()
expect(matchSite('https://reddit.com/r/all/top', sites)).toBe('ra')
expect(matchSite('https://reddit.com/r/allthings', sites)).toBeNull()
expect(matchSite('chrome://extensions', sites)).toBeNull()
expect(effectiveSites({})).toEqual(DEFAULT_SITES)

// blocking: `base` is today's snapshot, tasksTotal 2, tasksDone 1, procrastinatingUntil null
expect(decide(yt, base, now)).toEqual({ action: 'block', siteId: 'yt' })
expect(decide(yt, { ...base, tasksDone: 2 }, now)).toEqual({ action: 'allow' })
expect(decide(yt, { ...base, tasksTotal: 0, tasksDone: 0 }, now)).toEqual({ action: 'allow' })
expect(decide(yt, { ...base, procrastinatingUntil: +now + 1 }, now)).toEqual({ action: 'allow' })
expect(decide(yt, { ...base, procrastinatingUntil: +now }, now)).toEqual({ action: 'block', siteId: 'yt' })
expect(decide(yt, { ...base, day: yesterday }, now)).toEqual({ action: 'allow' })
expect(decide(yt, null, now)).toEqual({ action: 'allow' })
expect(isStale({ ...base, fetchedAt: +now - 300_001 }, now)).toBe(true)
expect(isStale({ ...base, fetchedAt: +now - 299_999 }, now)).toBe(false)
expect(isStale({ ...base, day: yesterday }, now)).toBe(true)

// reorder: day D1 holds a,b,c (order 0,1,2); D2 holds x,y (0,1)
expect(reorder(tasks, 'c', 'D1', 0)).toEqual([
  { id: 'c', day: 'D1', order: 0 }, { id: 'a', day: 'D1', order: 1 }, { id: 'b', day: 'D1', order: 2 }])
expect(sortById(reorder(tasks, 'a', 'D2', 1))).toEqual([
  { id: 'a', day: 'D2', order: 1 }, { id: 'b', day: 'D1', order: 0 },
  { id: 'c', day: 'D1', order: 1 }, { id: 'y', day: 'D2', order: 2 }])
expect(reorder(tasks, 'a', 'D1', 0)).toEqual([])
// gaps left by deleted tasks (orders 0,2,5) are closed; an unknown taskId returns []
```

- [ ] **Step 2: Run them.** `npm test -w @afk/shared` fails on missing modules.
- [ ] **Step 3: Implement.** `normalizeSite` requires a dot in the host and drops protocol, leading `www.`, query, hash and trailing slash. `matchSite` accepts only http(s), treats the entry's host as itself or a parent domain, and matches paths on whole segments. `reorder` returns only tasks whose day or order changes, sorted by day then order.
- [ ] **Step 4: Run them again.** All pass.
- [ ] **Step 5: Commit** `:sparkles: feat: adds shared blocking, site and reorder logic`.

---

### Task 3: Firestore rules

**Files:**
- Create: `firebase.json`, `.firebaserc`, `firebase/firestore.rules`, `firebase/test/rules.test.ts`
- Modify: root `package.json` (scripts `emulators`, `test:rules`)

**Interfaces:**
- Produces: document shapes for Task 4, exactly as in the spec's Data section. `test:rules` is `firebase emulators:exec --only firestore --project demo-astro-focus-kit "vitest run --config firebase/vitest.config.ts"`.

Limits: `name` 0-100 characters; `sites` a map of at most 200 entries; `procrastinationMinutes` an integer 1-59; task `title` 1-200, `description` 0-5000, `order` an integer >= 0, `day` matching `^\d{4}-\d{2}-\d{2}$`; reason `content` 1-2000, `siteId` 1-100, `siteUrl` 1-300. Rules can't loop over map values, so readers in Task 4 ignore site entries that aren't strings.

- [ ] **Step 1: Write the failing tests** with `@firebase/rules-unit-testing`, one `it` per line:
  - Alice can create, read and update her profile; create, list, update and delete her tasks; create and list her reasons.
  - Bob, and a signed-out visitor, cannot get, list, create, update or delete any of Alice's documents.
  - Each is denied: an extra field, a missing field, `status: 'x'`, `type: 'x'`, title of 0 and of 201 characters, minutes 0 and 60, `order: -1`, `day: '25/12/2026'`, `procrastinatingUntil: 'soon'`, reason content of 0 and of 2001 characters.
  - An update that leaves the resulting document invalid is denied.
  - Reasons can't be updated or deleted; profiles can't be deleted; `/other/doc` is denied.
- [ ] **Step 2: Run them.** `npm run test:rules` fails with the emulator's default rules.
- [ ] **Step 3: Write the rules.** Use one validator function per document type (`hasOnly` plus `hasAll` on keys), applied to `request.resource.data` on create and update.
- [ ] **Step 4: Configure `firebase.json`:** rules path, the emulator ports, and Hosting serving `web/dist` with all routes rewritten to `/index.html`, `Cache-Control: no-cache` on `/index.html` and `public,max-age=31536000,immutable` on `/assets/**`.
- [ ] **Step 5: Run them again.** All pass.
- [ ] **Step 6: Commit** `:lock: feat: adds firestore rules`.

---

### Task 4: Shared data access

**Files:**
- Create: `shared/src/{firestore,profile,tasks,reasons,snapshot}.ts`
- Modify: `shared/src/index.ts`, root `package.json` (script `test:data`, same shape as `test:rules`)
- Test: `shared/test-emulator/data.test.ts`

**Interfaces:**
- Consumes: Task 2 types; Task 3 shapes.
- Produces (`Db` is the lite `Firestore` type):

```ts
createDb(app: FirebaseApp, useEmulator: boolean): Db
ensureProfile(db: Db, uid: string, name: string): Promise<Profile>
getProfile(db: Db, uid: string): Promise<Profile | null>
addSite(db: Db, uid: string, url: string): Promise<string>          // site ID
updateSite(db: Db, uid: string, siteId: string, url: string): Promise<void>
removeSite(db: Db, uid: string, siteId: string): Promise<void>
setProcrastinationMinutes(db: Db, uid: string, minutes: number): Promise<void>
stopProcrastinating(db: Db, uid: string): Promise<void>
listTasks(db: Db, uid: string): Promise<Task[]>
listTasksBetween(db: Db, uid: string, fromDay: string, toDay: string): Promise<Task[]>   // inclusive
createTask(db: Db, uid: string, input: { title: string; description: string; day: string; order: number }): Promise<string>
updateTask(db: Db, uid: string, id: string, input: { title: string; description: string }): Promise<void>
setTaskDone(db: Db, uid: string, id: string, done: boolean, now: Date): Promise<void>
deleteTask(db: Db, uid: string, id: string): Promise<void>
moveTasks(db: Db, uid: string, moves: TaskMove[]): Promise<void>    // one batch
listReasons(db: Db, uid: string): Promise<Reason[]>
procrastinate(db: Db, uid: string, input: { content: string; siteId: string; siteUrl: string }, minutes: number, now: Date): Promise<number>
loadSnapshot(db: Db, uid: string, now: Date): Promise<Snapshot>
```

- [ ] **Step 1: Write the failing emulator tests** (real rules loaded, signed in as one user):
  - `ensureProfile` creates 13 sites, 20 minutes and `procrastinatingUntil: null`. A second call changes nothing, except that a non-empty name fills an empty stored one.
  - `addSite('https://www.x.com/')` stores `x.com`; `addSite('')` rejects with `InvalidSiteError` and writes nothing. `updateSite` and `removeSite` leave the other sites intact.
  - `createTask` stores `type: 'binary'`, `status: 'onCourse'`, `urgent` and `important` false, `conclusionDate: null`.
  - `setTaskDone(true)` gives `done` and the given time; `false` gives `todo` and `null`.
  - `moveTasks` applies all moves; if one targets a missing task, none apply.
  - `listTasksBetween` includes both end days and no others.
  - `procrastinate` with 20 minutes returns `+now + 1_200_000`, stores the same value in the profile and creates one reason. Invalid content changes neither document.
  - `loadSnapshot` counts only today's tasks, creates a missing profile, and returns default sites when the user has none.
- [ ] **Step 2: Run them.** `npm run test:data` fails.
- [ ] **Step 3: Implement.** Convert Timestamps to milliseconds in one mapper per document type. Use `new FieldPath('sites', id)` for single-site writes, `crypto.randomUUID()` for new site IDs, and a transaction in `ensureProfile`. No query may need a composite index; sort tasks by day and order in memory.
- [ ] **Step 4: Run them again.** All pass, along with `npm test -w @afk/shared`.
- [ ] **Step 5: Commit** `:sparkles: feat: adds shared firestore access`.

---

### Task 5: Web sign-in with Firebase Auth

**Files:**
- Create: `web/src/config/firebase.ts`, `web/.env.example`, `web/.env.development`
- Modify: `web/src/contexts/AuthProvider/{index.tsx,types.ts}`, `web/src/components/ProtectedLayout/{ProtectedLayout,WebLayout}.tsx`, `web/src/pages/{LoginPage,RegisterPage}.tsx`, `web/index.html` (title `Astro Focus Kit`)
- Delete: `web/src/hooks/useLocalStorage.tsx`
- Test: `web/src/contexts/AuthProvider/AuthProvider.test.tsx`, `web/src/components/ProtectedLayout/layouts.test.tsx`

**Interfaces:**
- Consumes: `createDb`, `ensureProfile`.
- Produces: `auth` and `db` from `config/firebase.ts`; `useAuth(): { ready: boolean; uid: string | null; email: string | null; authenticate(email, password): Promise<void>; register(name, email, password): Promise<void>; logout(): Promise<void> }`. Env vars `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, `VITE_USE_EMULATORS`.

- [ ] **Step 1: Write the failing tests** (Firebase modules mocked):
  - Before the first auth event, both layouts render neither their children nor a redirect. *(Review Focus 4)*
  - Ready and signed in: `ProtectedLayout` shows its children and `WebLayout` redirects to `/tasks`. Signed out: `ProtectedLayout` redirects to `/login`.
  - A signed-in auth event calls `ensureProfile` before `ready` becomes true. If it rejects, `ready` still becomes true and the error is logged.
  - `register('Ana', ...)` creates the account and calls `ensureProfile` with `'Ana'`.
  - `logout` signs out and clears the query cache.
- [ ] **Step 2: Run them.** `npm test -w @afk/web` fails.
- [ ] **Step 3: Implement.** `.env.development` holds emulator values, so `npm run dev` needs no real project. Login shows `Invalid email or password` for credential errors and `Could not connect. Try again.` for network errors. Register shows `This email is already registered` for `auth/email-already-in-use`. It goes to `/tasks` on success, because Firebase signs new users in, and it clears its loading state when password validation fails (today it stays stuck). Keep the existing password rules.
- [ ] **Step 4: Verify.** Tests pass. With `npm run emulators` and `npm run dev -w @afk/web`, register, refresh `/tasks`, sign out, sign in.
- [ ] **Step 5: Commit** `:sparkles: feat: signs in with firebase auth`.

---

### Task 6: Web screens on Firestore

**Files:**
- Create: `shared/src/messages.ts`, `web/src/services/extensionBridge.ts`, `web/src/data/quotes.json` (from `server/src/clients/quotes.json`, keeping only `q` and `a`)
- Modify: `web/src/services/{tasks/useTasksApi,reasons/useReasonsApi,sites/useSitesApi,timers/useTimersApi,sessions/useSessionsApi}`, both chart services, `Week.tsx`, `Day.tsx`, `Task.tsx`, `TaskOptions.tsx`, both `Timeline*Element.tsx`, `SettingsBlock.tsx`, `SettingsTimer.tsx`, `LandingPage.tsx`, `JournalPage.tsx`, `MetricsPage.tsx`, `common/types.ts`, `common/utils/*`
- Delete: `web/src/services/api.ts`, `web/src/contexts/AuthProvider/utils.ts`, `web/src/config/environmentConfig.ts`; the `axios` and `uuid` dependencies
- Test: `web/src/services/extensionBridge.test.ts`, `web/src/pages/LandingPage/LandingPage.test.tsx`, `web/src/components/Week/Week.test.tsx`

**Interfaces:**
- Consumes: Task 4 functions, `reorder`, `useAuth`.
- Produces, in `shared/src/messages.ts`:

```ts
const DATA_CHANGED = 'afk:data-changed'
const DATA_CHANGED_ACK = 'afk:data-changed-ack'
interface BridgeMessage { type: typeof DATA_CHANGED | typeof DATA_CHANGED_ACK; id: string }
```

  and in the web app `notifyExtension(timeoutMs = 2000): Promise<void>`, which never rejects.

- [ ] **Step 1: Write the failing tests.**
  - `notifyExtension` posts `DATA_CHANGED` to its own origin; resolves on an ack with the same `id`; ignores acks with another `id`, origin or source window; resolves after 2000 ms without one (fake timers).
  - Block page: "GO" with blank content saves nothing and shows `Write a reason first`. Two quick clicks call `procrastinate` once *(Review Focus 5)*. It goes to the site only after `notifyExtension` resolves. If saving fails, the text stays and an error shows.
  - Week: dropping a task calls `moveTasks` with `reorder`'s result; if it rejects, the board returns to the saved order and shows an error. Tasks stored with orders 0, 2, 5 render with consecutive drag indexes.
- [ ] **Step 2: Run them.** They fail.
- [ ] **Step 3: Replace the API hooks.** Keep hook names, get `uid` from `useAuth`, call shared functions. Every successful write to tasks, sites, timer or procrastination state calls `notifyExtension()`; only the block page awaits it.
- [ ] **Step 4: Update the screens.** Replace `registerDate` with `day` and `reasonDateTime` with `createdAt`. The board loads only the visible week (query key `['tasks', 'week', fromDay]`); Journal and Metrics load everything (`['tasks', 'all']`) with a 5-minute `staleTime`; writes invalidate `['tasks']`. A new task's order is the day's highest order plus 1. Metrics ignores tasks without a `conclusionDate`. The timer accepts whole numbers from 1 to 59. Failed saves show an alert and keep the input.
- [ ] **Step 5: Verify.** Tests, typecheck and build pass. `grep -rnE "axios|x-access-token|VITE_BASE_SERVER" web/src` finds nothing. Against the emulators, click through every screen: tasks (add, edit, finish, delete, drag within and across days), journal, metrics, blocked sites, timer, `/quotes`, `/block/youtube`.
- [ ] **Step 6: Commit** `:sparkles: feat: moves web screens to firestore`.

---

### Task 7: Extension background worker

**Files:**
- Create: `extension/src/background/{controller,firebase,index}.ts`, `extension/src/content/bridge.ts`, `extension/vite.content.config.ts`, `extension/.env.example`, `extension/.env.development`
- Modify: `extension/manifest.ts`, `extension/vite.config.ts`, `extension/package.json`, `shared/src/messages.ts`
- Delete: `extension/src/pages/{background,content}`
- Test: `extension/src/background/controller.test.ts`, `extension/src/content/bridge.test.ts`

**Interfaces:**
- Consumes: `decide`, `isStale`, `matchSite`, `loadSnapshot`, bridge messages.
- Produces:

```ts
// shared/src/messages.ts
type WorkerRequest = { type: 'sign-in'; email: string; password: string } | { type: 'sign-out' }
  | { type: 'refresh' } | { type: 'stop-procrastinating' }
type WorkerResponse = { ok: true } | { ok: false; error: 'invalid-credentials' | 'network' | 'unknown' }
interface ExtensionState { uid: string | null; email: string | null; snapshot: Snapshot | null }
const STATE_KEY = 'state'    // chrome.storage.local

// controller.ts
interface Deps {
  readState(): Promise<ExtensionState>; writeState(s: ExtensionState): Promise<void>
  loadSnapshot(uid: string, now: Date): Promise<Snapshot>
  signIn(email: string, password: string): Promise<{ uid: string; email: string }>
  signOut(): Promise<void>; stopProcrastinating(uid: string): Promise<void>
  listTabs(): Promise<{ id: number; url: string }[]>; redirect(tabId: number, url: string): Promise<void>
  setAlarm(when: number): void; clearAlarm(): void
  now(): Date; webBaseUrl: string
}
createController(deps: Deps): {
  onNavigate(tabId: number, url: string): Promise<void>; onAlarm(): Promise<void>
  handle(req: WorkerRequest): Promise<WorkerResponse> }
```

- [ ] **Step 1: Write the failing controller tests** with an in-memory `Deps`:
  - A listed site with unfinished tasks redirects to `${webBaseUrl}/block/yt`. An unlisted site calls neither `redirect` nor `loadSnapshot`.
  - A new controller over the same stored state still blocks. *(Review Focus 1)*
  - A listed site with a snapshot over 5 minutes old reloads, then re-checks open tabs. With a fresh snapshot, `loadSnapshot` isn't called.
  - `loadSnapshot` rejects: today's old snapshot still blocks, state is unchanged and nothing throws; yesterday's snapshot doesn't block. *(Review Focus 2)*
  - `sign-out` during a pending reload: state stays empty after it resolves. *(Review Focus 3)*
  - Two reloads at once share one `loadSnapshot` call; a `refresh` request arriving during a reload triggers one more after it, so its change isn't missed.
  - After a reload, the alarm is set to a future `procrastinatingUntil`, otherwise cleared. `onAlarm` redirects every open listed tab and no other.
  - `sign-in` stores uid, email and snapshot. Wrong credentials return `invalid-credentials` and store nothing. `sign-out` clears state and the alarm.
- [ ] **Step 2: Write the failing bridge tests.** It forwards `DATA_CHANGED` from the same window and origin as `{ type: 'refresh' }` and posts the ack with the same `id` after the response. It ignores other windows, origins and types. It doesn't throw when the extension was updated and `chrome.runtime` is gone.
- [ ] **Step 3: Run them.** `npm test -w @afk/extension` fails.
- [ ] **Step 4: Implement the controller and bridge.**
- [ ] **Step 5: Wire up `index.ts`.** Register all listeners synchronously at the top level: `tabs.onUpdated` (when `changeInfo.url` is set), `alarms.onAlarm`, `runtime.onMessage`, `runtime.onStartup`, `runtime.onInstalled`. Startup and install reload the snapshot if signed in; install also removes the old `user` key from `chrome.storage.sync`, which holds an old login token. Accept messages only from this extension's ID, and accept `sign-in`, `sign-out` and `stop-procrastinating` only when `sender.tab` is undefined. Wait for `auth.authStateReady()` before Firestore calls.
- [ ] **Step 6: Update the manifest and build.** Permissions are `storage`, `tabs`, `alarms`. The background is a module worker. The only content script is `bridge.js`, matching `VITE_WEB_BASE_URL` with its port removed plus `/*`. Remove `<all_urls>` and `web_accessible_resources`. Version comes from `EXTENSION_VERSION`, default `1.0.0`. Build the bridge separately as a single IIFE file, since content scripts can't use imports.
- [ ] **Step 7: Verify.** Tests and build pass, and `extension/dist/manifest.json` has no `<all_urls>`.
- [ ] **Step 8: Commit** `:sparkles: feat: blocks sites from the background worker`.

---

### Task 8: Extension popup

**Files:**
- Modify: `extension/src/popup/` (moved from `src/pages/popup`), its `Login`, `Home`, `Timer` and layouts, `extension/tsconfig.json` (`strict: true`)
- Create: `extension/src/popup/useExtensionState.ts`
- Delete: `extension/src/{contexts,services,hooks/useAuth.tsx,hooks/useLocalStorage.tsx,config}`; the `axios`, `moment` and `@tanstack/react-query` dependencies
- Test: `extension/src/popup/Popup.test.tsx`

**Interfaces:**
- Consumes: `ExtensionState`, `STATE_KEY`, `WorkerRequest`, `WorkerResponse`.
- Produces: `useExtensionState(): ExtensionState | null` (null while loading), following `chrome.storage.onChanged`. The popup never imports Firebase.

- [ ] **Step 1: Write the failing tests** with a fake `chrome`:
  - Signed out shows Login. `invalid-credentials` shows `Invalid email or password`, `network` shows `Could not connect. Try again.`; both keep the typed email. Success opens `${VITE_WEB_BASE_URL}/tasks`.
  - Signed in with 1 of 4 done shows Finished 1, Unfinished 3, 25% and the account's email. With 0 tasks or all done it shows "Go Procrastinate!".
  - `procrastinatingUntil` 65 seconds ahead shows `00:01:05` and counts down to Home at zero, never below `00:00:00`.
  - Opening the popup sends `refresh`. LOGOUT sends `sign-out`.
- [ ] **Step 2: Run them.** They fail.
- [ ] **Step 3: Implement**, keeping the current look. Add a line with the account's email to Home, and a link to `/register` on Login, since accounts are created only on the website.
- [ ] **Step 4: Verify.** Tests, typecheck, lint and build pass. Then do the spec's manual run in Chrome against the emulators, with the timer set to 1 minute: register, sign in to both, add a task for today, open youtube.com (blocked), search Google for "youtube.com" (not blocked), go anyway, wait 1 minute (blocked again), finish the task, open youtube.com (allowed).
- [ ] **Step 5: Commit** `:sparkles: feat: connects the popup to the background worker`.

---

### Task 9: Checks and web deploy

**Files:**
- Create: `.github/workflows/ci.yml`, `.github/workflows/deploy.yml`, `docs/deploy-setup.md`

**Interfaces:**
- Consumes: root scripts from Tasks 1, 3 and 4.
- Produces: `ci.yml`, run on pull requests and callable through `workflow_call`; `deploy.yml` with jobs `checks` and `web`; repository variables `FIREBASE_PROJECT_ID`, `GCP_WIF_PROVIDER`, `GCP_DEPLOY_SERVICE_ACCOUNT`, `VITE_WEB_BASE_URL` and the four `VITE_FIREBASE_*` values. None of these are secret.

- [ ] **Step 1: Write `ci.yml`:** Node 22, Java 21 for the emulator, `npm ci`, then lint, typecheck, `test`, `test:rules`, `test:data` and build.
- [ ] **Step 2: Write `deploy.yml`:** on push to `main` and on manual runs. `web` needs `checks`, uses permissions `contents: read` and `id-token: write`, builds with the real `VITE_*` values and `VITE_USE_EMULATORS=false`, signs in with `google-github-actions/auth@v3` using `service_account`, then runs `npx firebase deploy --only firestore:rules,hosting --project "$FIREBASE_PROJECT_ID" --non-interactive`. Use a `deploy` concurrency group that doesn't cancel running deploys.
- [ ] **Step 3: Write `docs/deploy-setup.md`** with exact console steps and `gcloud` commands for Anderson: Firebase project on Spark, email/password sign-in, Firestore in `southamerica-east1`, the deploy service account with `roles/firebasehosting.admin`, `roles/firebaserules.admin` and `roles/serviceusage.apiKeysViewer`, and a Workload Identity provider restricted to `assertion.repository == 'aloefflerj/astro-focus-kit' && assertion.ref == 'refs/heads/main'`. Include the fallback of a service account key stored as a GitHub secret.
- [ ] **Step 4: Verify locally.** Run every `ci.yml` command from a clean clone; all exit 0. Run `npx --yes github:rhysd/actionlint` or the `actionlint` binary on both files; no errors.
- [ ] **Step 5: Commit** `:rocket: chore: deploys web app and rules from main`.
- [ ] **Step 6: Go live, with Anderson.** Anderson completes `docs/deploy-setup.md`. Publish the branch through `after-hours-git` and open the PR; merge it with a **merge commit**, not a squash, to keep the imported history. Expected: `checks` and `web` succeed, and the live site passes the web half of the manual run. If the deploy fails on a missing permission, add only the role named in the error and record it in the doc.

---

### Task 10: Extension publishing

**Files:**
- Create: `scripts/publish-extension.mjs`
- Modify: `.github/workflows/deploy.yml`, `docs/deploy-setup.md`
- Test: `scripts/publish-extension.test.mjs`

**Interfaces:**
- Produces: `publishExtension({ fetch, token, publisherId, itemId, zip, sleep }): Promise<{ state: string }>`; repository variables `CWS_PUBLISHER_ID`, `CWS_ITEM_ID` (`eoepehbjoahjnefiddgjgaenfkfbihgm`), `CWS_SERVICE_ACCOUNT`.

- [ ] **Step 1: Write the failing tests** with a fake `fetch`:
  - Uploads the zip with `POST https://chromewebstore.googleapis.com/upload/v2/publishers/P/items/I:upload`, then calls `POST .../v2/publishers/P/items/I:publish`.
  - For `uploadState` `IN_PROGRESS` or `UPLOAD_IN_PROGRESS` (Google's docs use both), polls `GET .../v2/publishers/P/items/I:fetchStatus` every 5 seconds until `lastAsyncUploadState` is `SUCCEEDED`, for up to 5 minutes.
  - `FAILED`, a timeout or a non-2xx response throws with the response body in the message and never publishes. The token never appears in an error.
- [ ] **Step 2: Run them, implement, run again.** They fail, then pass.
- [ ] **Step 3: Add the `extension` job:** needs `web`; runs only if `vars.CWS_PUBLISHER_ID` is set and either `extension/`, `shared/` or `package-lock.json` changed since `github.event.before`, or a manual run set the `publish_extension` input. It builds with `EXTENSION_VERSION=1.0.${{ github.run_number }}.${{ github.run_attempt }}`, zips the contents of `extension/dist`, gets a token from the auth action (`token_format: access_token`, scope `https://www.googleapis.com/auth/chromewebstore`) and publishes.
- [ ] **Step 4: Extend `docs/deploy-setup.md`:** enable the Chrome Web Store API, add the service account under Account in the Developer Dashboard, allow the Workload Identity provider to use it, check that the live version is lower than `1.0`, turn on 2-step verification, and update the store's permission and privacy answers for the new permissions.
- [ ] **Step 5: Verify.** `actionlint` passes. With `CWS_PUBLISHER_ID` unset, a push to `main` skips the job and stays green. Once Anderson has finished the setup, a manual run ends with `PENDING_REVIEW` or `PUBLISHED`.
- [ ] **Step 6: Commit** `:rocket: chore: publishes the extension from main`.

---

### Task 11: Docs and retiring the old services

**Files:**
- Modify: `README.md`, `CLAUDE.md`, `TEST.md`, `astro-focus-kit.code-workspace`

- [ ] **Step 1: Update the docs.** README: new site address, separate website and extension sign-in, local setup (`npm install`, `npm run emulators`, `npm run dev`), and removal of the outdated extension zip link. CLAUDE.md and the workspace file: the new layout, scripts and environment variables. Both are currently untracked; ask Anderson before adding them to git.
- [ ] **Step 2: Verify.** Follow the README from a fresh clone to a running app. `grep -rniE "render|mongo|vercel|8614" README.md CLAUDE.md TEST.md` finds only deliberate mentions.
- [ ] **Step 3: Commit** `:memo: docs: documents the firebase setup`.
- [ ] **Step 4: Hand Anderson the retirement list**, to do once the new extension version is live: switch off Render, remove the Vercel project, delete the expired MongoDB cluster, archive the four old GitHub repos, and delete the local `client/`, `server/`, `chrome-extension/` and `env/` folders. Do none of these without explicit approval.
