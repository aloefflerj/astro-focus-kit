import {
  SIGNED_OUT,
  STATE_KEY,
  type ExtensionState,
  type WorkerRequest,
} from '@afk/shared/messages';
import {
  ALLOW_MUSIC_KEY,
  isYouTube,
  YOUTUBE_ORIGIN,
  type MusicRequest,
} from '../youtube';
import { createController } from './controller';
import {
  loadProfilePart,
  loadSnapshot,
  signIn,
  signInWithGoogle,
  signOut,
} from './firebase';
import { createMusicFinder } from './music';

const ALARM = 'procrastination-ends';
const TICK = 'focus-check';
const KNOWN_VIDEOS = 'knownVideos';
const YOUTUBE_API_KEY = import.meta.env.VITE_YOUTUBE_API_KEY;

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
  async allowsMusic() {
    if (!YOUTUBE_API_KEY) return false;
    const stored = await chrome.storage.local.get(ALLOW_MUSIC_KEY);
    return (
      !!stored[ALLOW_MUSIC_KEY] &&
      chrome.permissions.contains({ origins: [YOUTUBE_ORIGIN] })
    );
  },
  async showOnlyMusic(tabId) {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['youtube.js'],
      injectImmediately: true,
    });
  },
  setAlarm: (when) => void chrome.alarms.create(ALARM, { when }),
  clearAlarm: () => void chrome.alarms.clear(ALARM),
  now: () => new Date(),
  webBaseUrl: import.meta.env.VITE_WEB_BASE_URL,
});

const findMusic = createMusicFinder({
  async readKnown() {
    const stored = await chrome.storage.session.get<{
      [KNOWN_VIDEOS]?: Record<string, boolean>;
    }>(KNOWN_VIDEOS);
    return stored[KNOWN_VIDEOS] ?? {};
  },
  writeKnown: (known) => chrome.storage.session.set({ [KNOWN_VIDEOS]: known }),
  fetch: (...args) => fetch(...args),
  apiKey: YOUTUBE_API_KEY,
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
  (request: WorkerRequest | MusicRequest, sender, respond) => {
    if (sender.id !== chrome.runtime.id) return;
    if (request.type === 'find-music') {
      if (!sender.url || !isYouTube(sender.url)) return;
      findMusic(request.ids).then(respond, (error) => {
        console.warn('Could not check which videos are music', error);
        respond(null);
      });
      return true;
    }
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

// The popup closes on some systems when Chrome asks, and can't say it was allowed
chrome.permissions.onAdded.addListener(
  () => void controller.handle({ type: 'refresh' })
);

chrome.runtime.onStartup.addListener(
  () => void controller.handle({ type: 'refresh' })
);

chrome.runtime.onInstalled.addListener(() => {
  // Versions before Firebase kept a login token here
  void chrome.storage.sync.remove('user');
  void controller.handle({ type: 'refresh' });
});
