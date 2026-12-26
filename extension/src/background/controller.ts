import { decide, isStale, matchSite, type Snapshot } from '@afk/shared';
import {
  SIGNED_OUT,
  type ExtensionState,
  type WorkerRequest,
  type WorkerResponse,
} from '@afk/shared/messages';

/** Thrown by loadSnapshot when Firebase no longer has this user signed in. */
export class SessionEndedError extends Error {}

export interface Deps {
  readState(): Promise<ExtensionState>;
  writeState(state: ExtensionState): Promise<void>;
  loadSnapshot(uid: string, now: Date): Promise<Snapshot>;
  signIn(
    email: string,
    password: string
  ): Promise<{ uid: string; email: string }>;
  signInWithGoogle(): Promise<{ uid: string; email: string }>;
  signOut(): Promise<void>;
  listTabs(): Promise<{ id: number; url: string }[]>;
  redirect(tabId: number, url: string): Promise<void>;
  setAlarm(when: number): void;
  clearAlarm(): void;
  now(): Date;
  webBaseUrl: string;
}

const signInErrors: Record<
  string,
  'invalid-credentials' | 'network' | 'cancelled'
> = {
  'auth/invalid-credential': 'invalid-credentials',
  'auth/wrong-password': 'invalid-credentials',
  'auth/user-not-found': 'invalid-credentials',
  'auth/invalid-email': 'invalid-credentials',
  'auth/missing-password': 'invalid-credentials',
  'auth/network-request-failed': 'network',
  'google/cancelled': 'cancelled',
};

/**
 * Decides what to block. Chrome can stop the worker at any time, so everything that
 * must last is in the stored state; the variables here only matter while it runs.
 */
export function createController(deps: Deps) {
  // Goes up on every sign-in and sign-out, so that a slow reload can tell it is outdated
  let session = 0;
  let running: Promise<void> | null = null;
  let queued: Promise<void> | null = null;

  async function blockIfNeeded(
    tabId: number,
    url: string,
    snapshot: Snapshot | null
  ) {
    if (url.startsWith(deps.webBaseUrl)) return;
    const decision = decide(url, snapshot, deps.now());
    if (decision.action === 'allow') return;
    try {
      await deps.redirect(tabId, `${deps.webBaseUrl}/block/${decision.siteId}`);
    } catch (error) {
      console.warn('Could not redirect a tab; it may have been closed', error);
    }
  }

  async function checkOpenTabs(snapshot: Snapshot | null) {
    for (const { id, url } of await deps.listTabs())
      await blockIfNeeded(id, url, snapshot);
  }

  async function clearSession() {
    session++;
    deps.clearAlarm();
    await deps.writeState(SIGNED_OUT);
  }

  async function load() {
    const startedIn = session;
    const state = await deps.readState();
    if (!state.uid) return;

    let snapshot: Snapshot;
    try {
      snapshot = await deps.loadSnapshot(state.uid, deps.now());
    } catch (error) {
      if (session !== startedIn) return;
      if (error instanceof SessionEndedError) await clearSession();
      else console.warn('Could not reload; keeping the last copy', error);
      return;
    }
    if (session !== startedIn) return;

    await deps.writeState({ ...state, snapshot });
    const until = snapshot.procrastinatingUntil;
    if (until !== null && until > +deps.now()) deps.setAlarm(until);
    else deps.clearAlarm();
    await checkOpenTabs(snapshot);
  }

  /** Joins a reload that is already running. */
  function reload(): Promise<void> {
    running ??= load().finally(() => (running = null));
    return running;
  }

  /** Always reads data at least as new as this call. */
  function reloadLatest(): Promise<void> {
    if (!running) return reload();
    queued ??= running.then(() => {
      queued = null;
      return reload();
    });
    return queued;
  }

  async function startSession(
    signIn: () => ReturnType<Deps['signIn']>
  ): Promise<WorkerResponse> {
    try {
      const user = await signIn();
      session++;
      await deps.writeState({ ...user, snapshot: null });
    } catch (error) {
      const code = (error as { code?: string }).code ?? '';
      return { ok: false, error: signInErrors[code] ?? 'unknown' };
    }
    await reloadLatest();
    return { ok: true };
  }

  return {
    async onNavigate(tabId: number, url: string): Promise<void> {
      const { uid, snapshot } = await deps.readState();
      if (!uid) return;

      await blockIfNeeded(tabId, url, snapshot);

      const mayBeListed = snapshot
        ? matchSite(url, snapshot.sites) !== null
        : /^https?:/.test(url);
      if (mayBeListed && isStale(snapshot, deps.now())) await reload();
    },

    async onAlarm(): Promise<void> {
      const { snapshot } = await deps.readState();
      await checkOpenTabs(snapshot);
      // Past midnight the stored tasks are yesterday's; reloading checks the tabs again
      if (isStale(snapshot, deps.now())) await reload();
    },

    async handle(request: WorkerRequest): Promise<WorkerResponse> {
      switch (request.type) {
        case 'sign-in':
          return startSession(() =>
            deps.signIn(request.email, request.password)
          );
        case 'sign-in-google':
          return startSession(() => deps.signInWithGoogle());
        case 'sign-out':
          await clearSession();
          await deps.signOut();
          return { ok: true };
        case 'refresh':
          await reloadLatest();
          return { ok: true };
      }
    },
  };
}
