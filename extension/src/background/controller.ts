import {
  decide,
  hasTasksLeft,
  isStale,
  matchSite,
  type ProfilePart,
  type Snapshot,
} from '@afk/shared';
import {
  SIGNED_OUT,
  type ExtensionState,
  type WorkerRequest,
  type WorkerResponse,
} from '@afk/shared/messages';
import { isYouTube, isYouTubeMusic } from '../youtube';

/** The wizard can't tell Chrome that focus began, so the profile is read again. */
export const PROFILE_MAX_AGE_MS = 15_000;

/** Thrown when reading and Firebase no longer has this user signed in. */
export class SessionEndedError extends Error {}

export interface Deps {
  readState(): Promise<ExtensionState>;
  writeState(state: ExtensionState): Promise<void>;
  loadSnapshot(uid: string, now: Date): Promise<Snapshot>;
  loadProfilePart(uid: string): Promise<ProfilePart | null>;
  signIn(
    email: string,
    password: string
  ): Promise<{ uid: string; email: string }>;
  signInWithGoogle(): Promise<{ uid: string; email: string }>;
  signOut(): Promise<void>;
  listTabs(): Promise<{ id: number; url: string }[]>;
  redirect(tabId: number, url: string): Promise<void>;
  /** Whether the user lets music through on YouTube. */
  allowsMusic(): Promise<boolean>;
  /** Puts the script that shows only music on a YouTube tab. */
  showOnlyMusic(tabId: number): Promise<void>;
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
  let checking: Promise<void> | null = null;
  let loads = 0;
  let profileReadAt = -Infinity;

  async function blockIfNeeded(
    tabId: number,
    url: string,
    snapshot: Snapshot | null
  ) {
    if (url.startsWith(deps.webBaseUrl)) return;
    const decision = decide(url, snapshot, deps.now());
    if (decision.action === 'allow') return;
    const mayBeMusic = isYouTube(url) || isYouTubeMusic(url);
    if (mayBeMusic && (await deps.allowsMusic())) {
      if (isYouTubeMusic(url)) return;
      try {
        return await deps.showOnlyMusic(tabId);
      } catch (error) {
        console.warn('Could not filter YouTube; blocking it instead', error);
      }
    }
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

  function setEndAlarm({ procrastinatingUntil: until }: Snapshot) {
    if (until !== null && until > +deps.now()) deps.setAlarm(until);
    else deps.clearAlarm();
  }

  async function load() {
    const startedIn = session;
    const state = await deps.readState();
    if (!state.uid) return;
    loads++;
    profileReadAt = +deps.now();

    let snapshot: Snapshot;
    try {
      snapshot = await deps.loadSnapshot(state.uid, deps.now());
    } catch (error) {
      if (session !== startedIn) return;
      if (error instanceof SessionEndedError) await clearSession();
      else {
        console.warn('Could not reload; keeping the last copy', error);
        await checkOpenTabs(state.snapshot);
      }
      return;
    }
    if (session !== startedIn) return;

    await deps.writeState({ ...state, snapshot });
    setEndAlarm(snapshot);
    await checkOpenTabs(snapshot);
  }

  async function readProfile() {
    const startedIn = session;
    const { uid } = await deps.readState();
    if (!uid) return;
    const loadsBefore = loads;
    profileReadAt = +deps.now();

    let profile: ProfilePart | null;
    try {
      profile = await deps.loadProfilePart(uid);
    } catch (error) {
      if (session !== startedIn) return;
      if (error instanceof SessionEndedError) await clearSession();
      else console.warn('Could not check for focus time', error);
      return;
    }
    const state = await deps.readState();
    // A reload that began meanwhile has newer data
    if (session !== startedIn || loads !== loadsBefore) return;
    if (!profile || !state.snapshot) return;

    const snapshot = { ...state.snapshot, ...profile };
    await deps.writeState({ ...state, snapshot });
    setEndAlarm(snapshot);
  }

  /** The stored copy, with a profile that is at most a few seconds old. */
  async function withFreshProfile(): Promise<Snapshot | null> {
    if (running) await running;
    else if (+deps.now() - profileReadAt >= PROFILE_MAX_AGE_MS) {
      checking ??= readProfile().finally(() => (checking = null));
    }
    if (checking) await checking;
    return (await deps.readState()).snapshot;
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

      const mayBeListed = snapshot
        ? matchSite(url, snapshot.sites) !== null
        : /^https?:/.test(url);
      if (!mayBeListed) return;

      const now = deps.now();
      const blockedByTasks =
        snapshot !== null &&
        hasTasksLeft(snapshot, now) &&
        decide(url, snapshot, now).action === 'block';
      if (blockedByTasks) await blockIfNeeded(tabId, url, snapshot);

      if (isStale(snapshot, now)) await reload();
      // Focus time can have begun, or been stopped, since the last read
      else if (!blockedByTasks)
        await blockIfNeeded(tabId, url, await withFreshProfile());
    },

    /** Every minute. Only reads when a listed site is open and not blocked. */
    async onTick(): Promise<void> {
      const { uid, snapshot } = await deps.readState();
      if (!uid || !snapshot) return;
      const tabs = await deps.listTabs();
      const listed = tabs.some(
        ({ url }) =>
          !url.startsWith(deps.webBaseUrl) &&
          matchSite(url, snapshot.sites) !== null
      );
      if (listed) await checkOpenTabs(await withFreshProfile());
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
