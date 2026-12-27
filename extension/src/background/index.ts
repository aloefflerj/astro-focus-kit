import {
  SIGNED_OUT,
  STATE_KEY,
  type ExtensionState,
  type WorkerRequest,
} from '@afk/shared/messages';
import { createController } from './controller';
import {
  loadProfilePart,
  loadSnapshot,
  signIn,
  signInWithGoogle,
  signOut,
} from './firebase';

const ALARM = 'procrastination-ends';
const TICK = 'focus-check';

const controller = createController({
  async readState() {
    const stored = await chrome.storage.local.get<{
      [STATE_KEY]?: ExtensionState;
    }>(STATE_KEY);
    return stored[STATE_KEY] ?? SIGNED_OUT;
  },
  writeState: (state) => chrome.storage.local.set({ [STATE_KEY]: state }),
  loadSnapshot,
  loadProfilePart,
  signIn,
  signInWithGoogle,
  signOut,
  async listTabs() {
    const tabs = await chrome.tabs.query({});
    return tabs.flatMap(({ id, url }) =>
      id !== undefined && url ? [{ id, url }] : []
    );
  },
  async redirect(tabId, url) {
    await chrome.tabs.update(tabId, { url });
  },
  setAlarm: (when) => void chrome.alarms.create(ALARM, { when }),
  clearAlarm: () => void chrome.alarms.clear(ALARM),
  now: () => new Date(),
  webBaseUrl: import.meta.env.VITE_WEB_BASE_URL,
});

// Chrome wakes the worker only for listeners that are added right away, at the top level.
chrome.tabs.onUpdated.addListener((tabId, { url }) => {
  if (url) void controller.onNavigate(tabId, url);
});

chrome.alarms.onAlarm.addListener(({ name }) => {
  if (name === ALARM) void controller.onAlarm();
  if (name === TICK) void controller.onTick();
});

// Chrome can drop alarms when it restarts. Creating it again would put off the next one.
void chrome.alarms.get(TICK).then((alarm) => {
  if (!alarm) void chrome.alarms.create(TICK, { periodInMinutes: 1 });
});

chrome.runtime.onMessage.addListener(
  (request: WorkerRequest, sender, respond) => {
    if (sender.id !== chrome.runtime.id) return;
    // Web pages may only announce changes; signing in and out is for the popup
    const fromPopup = sender.url?.startsWith(chrome.runtime.getURL(''));
    if (!fromPopup && request.type !== 'refresh') return;

    controller.handle(request).then(respond, (error) => {
      console.error('Request failed', error);
      respond({ ok: false, error: 'unknown' });
    });
    return true;
  }
);

chrome.runtime.onStartup.addListener(
  () => void controller.handle({ type: 'refresh' })
);

chrome.runtime.onInstalled.addListener(() => {
  // Versions before Firebase kept a login token here
  void chrome.storage.sync.remove('user');
  void controller.handle({ type: 'refresh' });
});
