import { decide } from '@afk/shared/blocking';
import {
  SIGNED_OUT,
  STATE_KEY,
  type ExtensionState,
} from '@afk/shared/messages';
import {
  ALLOW_MUSIC_KEY,
  type MusicRequest,
  type MusicResponse,
} from '../youtube';
import { createYouTubeFilter } from './youtubeFilter';

declare global {
  interface Window {
    /** Set by the script that is already on this page. */
    afkIsRunning?: () => boolean;
  }
}

// Put on YouTube's pages by the worker, again on every visit
async function start() {
  // Gone after the extension was updated or removed while this page stayed open
  const isRunning = () => !!chrome.runtime?.id;
  window.afkIsRunning = isRunning;

  const keys = [STATE_KEY, ALLOW_MUSIC_KEY];
  let stored = await chrome.storage.local.get(keys);

  const filter = createYouTubeFilter({
    blockPageFor(url) {
      if (!stored[ALLOW_MUSIC_KEY]) return null; // the worker blocks the page
      const { snapshot } = (stored[STATE_KEY] as ExtensionState) ?? SIGNED_OUT;
      const decision = decide(url, snapshot, new Date());
      return decision.action === 'block'
        ? `${import.meta.env.VITE_WEB_BASE_URL}/block/${decision.siteId}`
        : null;
    },
    findMusic: (ids) =>
      chrome.runtime.sendMessage<MusicRequest, MusicResponse>({
        type: 'find-music',
        ids,
      }),
    leave: (url) => location.assign(url),
  });

  let soon: ReturnType<typeof setTimeout> | undefined;
  const observer = new MutationObserver(() => {
    soon ??= setTimeout(() => {
      soon = undefined;
      update();
    }, 100);
  });
  // Focus time and breaks also end without any change on the page
  const interval = setInterval(update, 500);

  function update() {
    if (isRunning()) return filter.update();
    clearInterval(interval);
    observer.disconnect();
    filter.stop();
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    for (const key of keys)
      if (changes[key]) stored = { ...stored, [key]: changes[key].newValue };
    update();
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributeFilter: ['href'],
  });
  update();
}

if (!window.afkIsRunning?.()) void start();
