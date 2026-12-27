import type { ProfilePart, Snapshot } from '@afk/shared';
import { SIGNED_OUT, type ExtensionState } from '@afk/shared/messages';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createController, SessionEndedError } from './controller';

const WEB = 'https://astro.example';
const YT = 'https://www.youtube.com/watch?v=1';
const now = new Date(2026, 11, 25, 15, 0, 0);
const MINUTE = 60_000;

const snapshot = (changes: Partial<Snapshot> = {}): Snapshot => ({
  day: '2026-12-25',
  fetchedAt: +now,
  sites: { yt: 'youtube.com' },
  tasksTotal: 2,
  tasksDone: 1,
  procrastinationMinutes: 20,
  procrastinatingUntil: null,
  focusUntil: null,
  ...changes,
});

const signedIn = (current: Snapshot | null): ExtensionState => ({
  uid: 'u1',
  email: 'ana@example.com',
  snapshot: current,
});

let state: ExtensionState;
let tabs: { id: number; url: string }[];
let profile: ProfilePart | null;
let time: Date;

function createDeps() {
  return {
    readState: vi.fn(async () => state),
    writeState: vi.fn(async (next: ExtensionState) => {
      state = next;
    }),
    loadSnapshot: vi.fn<(uid: string, now: Date) => Promise<Snapshot>>(
      async () => snapshot()
    ),
    loadProfilePart: vi.fn(async (_uid: string) => profile),
    signIn: vi.fn(async (email: string, _password: string) => ({
      uid: 'u1',
      email,
    })),
    signInWithGoogle: vi.fn(async () => ({
      uid: 'u1',
      email: 'ana@example.com',
    })),
    signOut: vi.fn(async () => {}),
    listTabs: vi.fn(async () => tabs),
    redirect: vi.fn(async (_tabId: number, _url: string) => {}),
    allowsMusic: vi.fn(async () => false),
    showOnlyMusic: vi.fn(async (_tabId: number) => {}),
    setAlarm: vi.fn(),
    clearAlarm: vi.fn(),
    now: () => time,
    webBaseUrl: WEB,
  };
}
let deps: ReturnType<typeof createDeps>;

/** A promise that the test settles by hand. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
}

beforeEach(() => {
  state = signedIn(snapshot());
  tabs = [];
  time = now;
  profile = {
    sites: { yt: 'youtube.com' },
    procrastinationMinutes: 20,
    procrastinatingUntil: null,
    focusUntil: null,
  };
  deps = createDeps();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('visiting a page', () => {
  it('blocks a listed site from the stored copy, without the network', async () => {
    await createController(deps).onNavigate(7, YT);
    expect(deps.redirect).toHaveBeenCalledWith(7, `${WEB}/block/yt`);
    expect(deps.loadSnapshot).not.toHaveBeenCalled();
  });

  it('still blocks after Chrome restarted the worker', async () => {
    await createController(deps).handle({ type: 'refresh' });
    deps.redirect.mockClear();
    await createController(deps).onNavigate(7, YT);
    expect(deps.redirect).toHaveBeenCalledWith(7, `${WEB}/block/yt`);
  });

  it('never uses the network for a site that is not listed', async () => {
    state = signedIn(snapshot({ fetchedAt: 0, day: '2026-12-01' }));
    await createController(deps).onNavigate(7, 'https://example.com/');
    expect(deps.redirect).not.toHaveBeenCalled();
    expect(deps.loadSnapshot).not.toHaveBeenCalled();
  });

  it('does nothing when signed out', async () => {
    state = SIGNED_OUT;
    await createController(deps).onNavigate(7, YT);
    expect(deps.redirect).not.toHaveBeenCalled();
    expect(deps.loadSnapshot).not.toHaveBeenCalled();
  });

  it('never blocks the web app itself', async () => {
    state = signedIn(snapshot({ sites: { own: 'astro.example' } }));
    await createController(deps).onNavigate(7, `${WEB}/block/own`);
    expect(deps.redirect).not.toHaveBeenCalled();
  });

  it('reloads an old copy and checks the open tabs again', async () => {
    state = signedIn(
      snapshot({ tasksDone: 2, fetchedAt: +now - 5 * MINUTE - 1 })
    );
    tabs = [{ id: 7, url: YT }];
    await createController(deps).onNavigate(7, YT);
    expect(deps.loadSnapshot).toHaveBeenCalledWith('u1', now);
    expect(deps.redirect).toHaveBeenCalledWith(7, `${WEB}/block/yt`);
  });

  it('loads a copy when there is none yet', async () => {
    state = signedIn(null);
    tabs = [{ id: 7, url: YT }];
    await createController(deps).onNavigate(7, YT);
    expect(deps.redirect).toHaveBeenCalledWith(7, `${WEB}/block/yt`);
  });
});

describe('with music allowed on YouTube', () => {
  beforeEach(() => deps.allowsMusic.mockResolvedValue(true));

  it('filters YouTube instead of blocking it', async () => {
    await createController(deps).onNavigate(7, YT);
    expect(deps.showOnlyMusic).toHaveBeenCalledWith(7);
    expect(deps.redirect).not.toHaveBeenCalled();
  });

  it('lets YouTube Music through', async () => {
    await createController(deps).onNavigate(7, 'https://music.youtube.com/');
    expect(deps.showOnlyMusic).not.toHaveBeenCalled();
    expect(deps.redirect).not.toHaveBeenCalled();
  });

  it('blocks YouTube when it cannot be filtered', async () => {
    deps.showOnlyMusic.mockRejectedValue(new Error('no permission'));
    await createController(deps).onNavigate(7, YT);
    expect(deps.redirect).toHaveBeenCalledWith(7, `${WEB}/block/yt`);
  });

  it('still blocks the other sites and addresses', async () => {
    state = signedIn(snapshot({ sites: { x: 'x.com', yt: 'youtube.com' } }));
    const controller = createController(deps);
    await controller.onNavigate(7, 'https://x.com/');
    await controller.onNavigate(8, 'https://m.youtube.com/watch?v=1');
    expect(deps.redirect.mock.calls).toEqual([
      [7, `${WEB}/block/x`],
      [8, `${WEB}/block/yt`],
    ]);
  });

  it('leaves YouTube alone when nothing is blocked', async () => {
    state = signedIn(snapshot({ tasksDone: 2 }));
    await createController(deps).onNavigate(7, YT);
    expect(deps.showOnlyMusic).not.toHaveBeenCalled();
  });
});

describe('when reloading fails', () => {
  beforeEach(() => {
    deps.loadSnapshot.mockRejectedValue(new Error('offline'));
  });

  it("keeps blocking with today's copy", async () => {
    const old = signedIn(snapshot({ fetchedAt: +now - 60 * MINUTE }));
    state = old;
    await createController(deps).onNavigate(7, YT);
    expect(deps.redirect).toHaveBeenCalledWith(7, `${WEB}/block/yt`);
    expect(state).toEqual(old);
  });

  it("does not block with yesterday's copy", async () => {
    state = signedIn(snapshot({ day: '2026-12-24' }));
    await createController(deps).onNavigate(7, YT);
    expect(deps.redirect).not.toHaveBeenCalled();
  });

  it('signs out when Firebase no longer accepts the session', async () => {
    deps.loadSnapshot.mockRejectedValue(new SessionEndedError());
    await createController(deps).handle({ type: 'refresh' });
    expect(state).toEqual(SIGNED_OUT);
  });
});

describe('reloading', () => {
  it('does not bring data back after signing out', async () => {
    const load = deferred<Snapshot>();
    deps.loadSnapshot.mockReturnValue(load.promise);
    const controller = createController(deps);
    const refresh = controller.handle({ type: 'refresh' });
    await vi.waitFor(() => expect(deps.loadSnapshot).toHaveBeenCalled());

    await controller.handle({ type: 'sign-out' });
    load.resolve(snapshot());
    await refresh;
    expect(state).toEqual(SIGNED_OUT);
    expect(deps.setAlarm).not.toHaveBeenCalled();
  });

  it('is shared by visits that happen at the same time', async () => {
    state = signedIn(snapshot({ fetchedAt: 0 }));
    const controller = createController(deps);
    await Promise.all([
      controller.onNavigate(1, YT),
      controller.onNavigate(2, YT),
    ]);
    expect(deps.loadSnapshot).toHaveBeenCalledTimes(1);
  });

  it('runs once more for a change announced while it was running', async () => {
    const first = deferred<Snapshot>();
    deps.loadSnapshot.mockReturnValueOnce(first.promise);
    deps.loadSnapshot.mockResolvedValueOnce(snapshot({ tasksDone: 2 }));
    const controller = createController(deps);
    const requests = [controller.handle({ type: 'refresh' })];
    await vi.waitFor(() => expect(deps.loadSnapshot).toHaveBeenCalled());
    requests.push(
      controller.handle({ type: 'refresh' }),
      controller.handle({ type: 'refresh' })
    );

    first.resolve(snapshot());
    await Promise.all(requests);
    expect(deps.loadSnapshot).toHaveBeenCalledTimes(2);
    expect(state.snapshot?.tasksDone).toBe(2);
  });
});

describe('procrastination time', () => {
  it('sets an alarm for its end', async () => {
    const until = +now + 20 * MINUTE;
    deps.loadSnapshot.mockResolvedValue(
      snapshot({ procrastinatingUntil: until })
    );
    await createController(deps).handle({ type: 'refresh' });
    expect(deps.setAlarm).toHaveBeenCalledWith(until);
  });

  it.each([null, +now - 1])(
    'clears the alarm when the end is %s',
    async (until) => {
      deps.loadSnapshot.mockResolvedValue(
        snapshot({ procrastinatingUntil: until })
      );
      await createController(deps).handle({ type: 'refresh' });
      expect(deps.clearAlarm).toHaveBeenCalled();
      expect(deps.setAlarm).not.toHaveBeenCalled();
    }
  );

  it('blocks every open listed tab when it ends, and no other', async () => {
    tabs = [
      { id: 1, url: YT },
      { id: 2, url: 'https://example.com' },
      { id: 3, url: 'https://m.youtube.com' },
    ];
    await createController(deps).onAlarm();
    expect(deps.redirect.mock.calls.map(([id]) => id)).toEqual([1, 3]);
  });

  it('blocks when it ends while offline', async () => {
    state = signedIn(snapshot({ fetchedAt: +now - 20 * MINUTE }));
    tabs = [{ id: 1, url: YT }];
    deps.loadSnapshot.mockRejectedValue(new Error('offline'));
    await createController(deps).onAlarm();
    expect(deps.redirect).toHaveBeenCalledWith(1, `${WEB}/block/yt`);
  });

  it('loads the new day when it ends after midnight', async () => {
    state = signedIn(snapshot({ day: '2026-12-24' }));
    tabs = [{ id: 1, url: YT }];
    await createController(deps).onAlarm();
    expect(deps.redirect).toHaveBeenCalledWith(1, `${WEB}/block/yt`);
  });

  it('keeps going when one tab was closed meanwhile', async () => {
    tabs = [
      { id: 1, url: YT },
      { id: 3, url: YT },
    ];
    deps.redirect.mockRejectedValueOnce(new Error('No tab with id: 1'));
    await createController(deps).onAlarm();
    expect(deps.redirect).toHaveBeenCalledTimes(2);
  });
});

describe('focus time', () => {
  const until = +now + 25 * MINUTE;
  const free = () => signedIn(snapshot({ tasksDone: 2 }));
  const focusing = () =>
    signedIn(snapshot({ tasksDone: 2, focusUntil: until }));
  const focus = (focusUntil: number | null) =>
    (profile = { ...profile!, focusUntil });
  const blocked = () => deps.redirect.mock.calls.map(([id]) => id);

  it('blocks a visit right after it began, with one small read', async () => {
    state = free();
    focus(until);
    await createController(deps).onNavigate(7, YT);
    expect(blocked()).toEqual([7]);
    expect(deps.loadProfilePart).toHaveBeenCalledTimes(1);
    expect(deps.loadSnapshot).not.toHaveBeenCalled();
    expect(state.snapshot).toMatchObject({ focusUntil: until, tasksDone: 2 });
  });

  it('blocks sites that were already open', async () => {
    state = free();
    focus(until);
    tabs = [
      { id: 1, url: YT },
      { id: 2, url: 'https://example.com' },
    ];
    await createController(deps).onTick();
    expect(blocked()).toEqual([1]);
  });

  it('never reads for pages that are not listed', async () => {
    state = free();
    tabs = [
      { id: 2, url: 'https://example.com' },
      { id: 3, url: `${WEB}/block/yt` },
    ];
    const controller = createController(deps);
    await controller.onTick();
    await controller.onNavigate(2, 'https://example.com');
    state = SIGNED_OUT;
    tabs = [{ id: 1, url: YT }];
    await controller.onTick();
    expect(deps.loadProfilePart).not.toHaveBeenCalled();
    expect(deps.loadSnapshot).not.toHaveBeenCalled();
  });

  it('reads at most once in 15 seconds', async () => {
    state = free();
    const controller = createController(deps);
    await Promise.all([
      controller.onNavigate(1, YT),
      controller.onNavigate(2, YT),
    ]);
    time = new Date(+now + 14_999);
    await controller.onNavigate(1, YT);
    expect(deps.loadProfilePart).toHaveBeenCalledTimes(1);
    time = new Date(+now + 15_000);
    await controller.onNavigate(1, YT);
    expect(deps.loadProfilePart).toHaveBeenCalledTimes(2);
  });

  it('lets the user in after it is stopped early', async () => {
    state = focusing();
    await createController(deps).onNavigate(7, YT);
    expect(blocked()).toEqual([]);
    expect(state.snapshot?.focusUntil).toBeNull();
  });

  it('ends by itself', async () => {
    state = focusing();
    focus(until);
    time = new Date(until);
    await createController(deps).onNavigate(7, YT);
    expect(blocked()).toEqual([]);
  });

  it('goes on blocking while offline', async () => {
    state = focusing();
    deps.loadProfilePart.mockRejectedValue(new Error('offline'));
    await createController(deps).onNavigate(7, YT);
    expect(blocked()).toEqual([7]);

    // With an old copy it tries to load everything, which fails too
    state = signedIn({ ...focusing().snapshot!, fetchedAt: 0 });
    deps.loadSnapshot.mockRejectedValue(new Error('offline'));
    tabs = [{ id: 8, url: YT }];
    await createController(deps).onNavigate(8, YT);
    expect(blocked()).toEqual([7, 8]);
  });

  it('ends a break that was running', async () => {
    state = signedIn(snapshot({ procrastinatingUntil: until }));
    focus(until);
    tabs = [{ id: 1, url: YT }];
    await createController(deps).onTick();
    expect(blocked()).toEqual([1]);
    expect(deps.clearAlarm).toHaveBeenCalled();
  });

  it('does not undo a break that begins during the read', async () => {
    state = focusing();
    const slow = deferred<ProfilePart>();
    deps.loadProfilePart.mockReturnValue(slow.promise);
    const controller = createController(deps);
    const visit = controller.onNavigate(7, YT);
    await vi.waitFor(() => expect(deps.loadProfilePart).toHaveBeenCalled());

    deps.loadSnapshot.mockResolvedValue(
      snapshot({ focusUntil: until, procrastinatingUntil: until })
    );
    await controller.handle({ type: 'refresh' });
    slow.resolve({ ...profile!, focusUntil: until });
    await visit;
    expect(state.snapshot?.procrastinatingUntil).toBe(until);
    expect(blocked()).toEqual([]);
  });

  it('does not bring data back after signing out', async () => {
    state = free();
    const slow = deferred<ProfilePart>();
    deps.loadProfilePart.mockReturnValue(slow.promise);
    const controller = createController(deps);
    const visit = controller.onNavigate(7, YT);
    await vi.waitFor(() => expect(deps.loadProfilePart).toHaveBeenCalled());
    await controller.handle({ type: 'sign-out' });
    slow.resolve({ ...profile!, focusUntil: until });
    await visit;
    expect(state).toEqual(SIGNED_OUT);
    expect(blocked()).toEqual([]);
  });

  it('signs out when Firebase no longer accepts the session', async () => {
    state = free();
    deps.loadProfilePart.mockRejectedValue(new SessionEndedError());
    await createController(deps).onNavigate(7, YT);
    expect(state).toEqual(SIGNED_OUT);
  });
});

describe('signing in and out', () => {
  const request = {
    type: 'sign-in',
    email: 'ana@example.com',
    password: 'pw',
  } as const;

  it('stores the user and their data', async () => {
    state = SIGNED_OUT;
    expect(await createController(deps).handle(request)).toEqual({ ok: true });
    expect(state).toEqual(signedIn(snapshot()));
  });

  it.each([
    ['auth/invalid-credential', 'invalid-credentials'],
    ['auth/wrong-password', 'invalid-credentials'],
    ['auth/user-not-found', 'invalid-credentials'],
    ['auth/invalid-email', 'invalid-credentials'],
    ['auth/missing-password', 'invalid-credentials'],
    ['auth/network-request-failed', 'network'],
    ['auth/internal-error', 'unknown'],
  ])('reports %s as %s and stores nothing', async (code, error) => {
    state = SIGNED_OUT;
    deps.signIn.mockRejectedValue(Object.assign(new Error(), { code }));
    expect(await createController(deps).handle(request)).toEqual({
      ok: false,
      error,
    });
    expect(state).toEqual(SIGNED_OUT);
  });

  it('signs in with Google', async () => {
    state = SIGNED_OUT;
    const response = await createController(deps).handle({
      type: 'sign-in-google',
    });
    expect(response).toEqual({ ok: true });
    expect(state).toEqual(signedIn(snapshot()));
  });

  it('stores nothing when Google sign-in is cancelled', async () => {
    state = SIGNED_OUT;
    deps.signInWithGoogle.mockRejectedValue(
      Object.assign(new Error(), { code: 'google/cancelled' })
    );
    expect(
      await createController(deps).handle({ type: 'sign-in-google' })
    ).toEqual({
      ok: false,
      error: 'cancelled',
    });
    expect(state).toEqual(SIGNED_OUT);
  });

  it('succeeds even if the first load fails', async () => {
    state = SIGNED_OUT;
    deps.loadSnapshot.mockRejectedValue(new Error('offline'));
    expect(await createController(deps).handle(request)).toEqual({ ok: true });
    expect(state).toEqual(signedIn(null));
  });

  it('forgets everything on sign-out', async () => {
    expect(await createController(deps).handle({ type: 'sign-out' })).toEqual({
      ok: true,
    });
    expect(state).toEqual(SIGNED_OUT);
    expect(deps.signOut).toHaveBeenCalled();
    expect(deps.clearAlarm).toHaveBeenCalled();
  });
});
