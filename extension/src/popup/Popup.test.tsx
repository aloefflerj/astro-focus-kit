import type { Snapshot } from '@afk/shared';
import {
  SIGNED_OUT,
  STATE_KEY,
  type ExtensionState,
} from '@afk/shared/messages';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Popup from './Popup';

const now = new Date(2026, 11, 25, 15, 0, 0);
const snapshot: Snapshot = {
  day: '2026-12-25',
  fetchedAt: +now,
  sites: {},
  tasksTotal: 4,
  tasksDone: 1,
  procrastinationMinutes: 20,
  procrastinatingUntil: null,
  focusUntil: null,
};
const signedIn = (changes: Partial<Snapshot> = {}): ExtensionState => ({
  uid: 'u1',
  email: 'ana@example.com',
  snapshot: { ...snapshot, ...changes },
});

type Listener = (changes: object, area: string) => void;
let listener: Listener;
const sendMessage = vi.fn();
const createTab = vi.fn();

async function open(state?: ExtensionState) {
  vi.stubGlobal('chrome', {
    runtime: { sendMessage },
    tabs: { create: createTab },
    storage: {
      local: { get: async () => (state ? { [STATE_KEY]: state } : {}) },
      onChanged: {
        addListener: (added: Listener) => (listener = added),
        removeListener: () => {},
      },
    },
  });
  await act(async () => void render(<Popup />));
}

beforeEach(() => {
  vi.useFakeTimers({ now });
  vi.stubEnv('VITE_WEB_BASE_URL', 'https://astro.example');
  vi.stubGlobal('alert', vi.fn());
  sendMessage.mockReset().mockResolvedValue({ ok: true });
  createTab.mockReset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it('asks the worker for fresh data when it opens', async () => {
  await open(signedIn());
  expect(sendMessage).toHaveBeenCalledWith({ type: 'refresh' });
});

describe('signed out', () => {
  async function submit(response: object) {
    await open();
    sendMessage.mockResolvedValue(response);
    const email =
      screen.getByPlaceholderText<HTMLInputElement>('Type your email');
    fireEvent.change(email, { target: { value: 'ana@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('Type your password'), {
      target: { value: 'pw' },
    });
    await act(async () => void fireEvent.click(screen.getByText('LOGIN')));
    return email;
  }

  it('signs in and opens the tasks', async () => {
    await submit({ ok: true });
    expect(sendMessage).toHaveBeenCalledWith({
      type: 'sign-in',
      email: 'ana@example.com',
      password: 'pw',
    });
    expect(createTab).toHaveBeenCalledWith({
      url: 'https://astro.example/tasks',
    });
  });

  it.each([
    ['invalid-credentials', 'Invalid email or password'],
    ['network', 'Could not connect. Try again.'],
    ['unknown', 'Something went wrong. Try again.'],
  ])('explains %s and keeps the email', async (error, message) => {
    const email = await submit({ ok: false, error });
    expect(alert).toHaveBeenCalledWith(message);
    expect(email.value).toBe('ana@example.com');
    expect(createTab).not.toHaveBeenCalled();
  });

  it('signs in with Google', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'client-1');
    await open();
    await act(
      async () => void fireEvent.click(screen.getByText('CONTINUE WITH GOOGLE'))
    );
    expect(sendMessage).toHaveBeenCalledWith({ type: 'sign-in-google' });
    expect(createTab).toHaveBeenCalledWith({
      url: 'https://astro.example/tasks',
    });
  });

  it('says nothing when Google sign-in is cancelled', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'client-1');
    await open();
    sendMessage.mockResolvedValue({ ok: false, error: 'cancelled' });
    await act(
      async () => void fireEvent.click(screen.getByText('CONTINUE WITH GOOGLE'))
    );
    expect(alert).not.toHaveBeenCalled();
    expect(createTab).not.toHaveBeenCalled();
  });

  it('hides Google sign-in until it is set up', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '');
    await open();
    expect(screen.queryByText('CONTINUE WITH GOOGLE')).toBeNull();
  });

  it('links to the registration page', async () => {
    await open(SIGNED_OUT);
    fireEvent.click(screen.getByText('Create an account'));
    expect(createTab).toHaveBeenCalledWith({
      url: 'https://astro.example/register',
    });
  });
});

describe('signed in', () => {
  it("shows today's progress and the account", async () => {
    await open(signedIn());
    screen.getByText('Finished: 1');
    screen.getByText('Unfinished: 3');
    screen.getByText('25%');
    screen.getByText('ana@example.com');
  });

  it.each([
    ['there are no tasks', { tasksTotal: 0, tasksDone: 0 }],
    ['all tasks are done', { tasksTotal: 4, tasksDone: 4 }],
  ])('lets the user procrastinate when %s', async (_, changes) => {
    await open(signedIn(changes));
    screen.getByText('Procrastinate!');
  });

  it("does not show another day's numbers", async () => {
    await open(signedIn({ day: '2026-12-24' }));
    screen.getByText('Fetching...');
  });

  it('can open the tasks and log out before the numbers arrive', async () => {
    await open({ ...signedIn(), snapshot: null });
    screen.getByText('ana@example.com');
    fireEvent.click(screen.getByText('TASKS'));
    expect(createTab).toHaveBeenCalledWith({
      url: 'https://astro.example/tasks',
    });
    fireEvent.click(screen.getByText('LOGOUT'));
    expect(sendMessage).toHaveBeenCalledWith({ type: 'sign-out' });
  });

  it('follows changes made by the worker', async () => {
    await open({ ...signedIn(), snapshot: null });
    screen.getByText('Fetching...');
    act(() => listener({ [STATE_KEY]: { newValue: signedIn() } }, 'local'));
    screen.getByText('Finished: 1');
  });

  it('logs out', async () => {
    await open(signedIn());
    fireEvent.click(screen.getByText('LOGOUT'));
    expect(sendMessage).toHaveBeenCalledWith({ type: 'sign-out' });
  });
});

describe('procrastinating', () => {
  it('starts at the right time in a popup that was already open', async () => {
    await open(signedIn());
    act(() => void vi.advanceTimersByTime(10_000));
    const newValue = signedIn({ procrastinatingUntil: Date.now() + 60_000 });
    act(() => listener({ [STATE_KEY]: { newValue } }, 'local'));
    screen.getByText('00:01:00');
  });

  it('counts down and then shows the tasks', async () => {
    await open(signedIn({ procrastinatingUntil: +now + 65_000 }));
    screen.getByText('00:01:05');
    act(() => void vi.advanceTimersByTime(64_000));
    screen.getByText('00:00:01');
    act(() => void vi.advanceTimersByTime(1_000));
    screen.getByText('Daily Tasks');
  });
});

describe('focus time', () => {
  it('counts down, with the menu still there', async () => {
    await open(signedIn({ tasksDone: 4, focusUntil: +now + 65_000 }));
    screen.getByText('Focus');
    screen.getByText('00:01:05');
    screen.getByText('LOGOUT');
    expect(screen.queryByText('Procrastinate!')).toBeNull();
    act(() => void vi.advanceTimersByTime(65_000));
    screen.getByText('Procrastinate!');
  });

  it('shows a break first', async () => {
    const changes = {
      focusUntil: +now + 65_000,
      procrastinatingUntil: +now + 5_000,
    };
    await open(signedIn(changes));
    screen.getByText('Procrastination');
    screen.getByText('00:00:05');
    act(() => void vi.advanceTimersByTime(5_000));
    screen.getByText('00:01:00');
  });
});
