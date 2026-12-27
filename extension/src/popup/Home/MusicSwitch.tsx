import { useEffect, useState } from 'react';
import { ALLOW_MUSIC_KEY, YOUTUBE_ORIGIN } from '../../youtube';
import { askWorker } from '../worker';
import style from './Home.module.scss';

const origins = [YOUTUBE_ORIGIN];

/** Chrome asks for access to YouTube the first time this is turned on. */
export function MusicSwitch() {
  const [on, setOn] = useState<boolean | null>(null);

  useEffect(() => {
    void Promise.all([
      chrome.storage.local.get(ALLOW_MUSIC_KEY),
      chrome.permissions.contains({ origins }),
    ]).then(([stored, allowed]) => setOn(!!stored[ALLOW_MUSIC_KEY] && allowed));
  }, []);

  const change = async (next: boolean) => {
    // Asked before anything else, because Chrome only accepts it right after the
    // click. Its window can close this popup, so the choice is saved meanwhile.
    const asked = next ? chrome.permissions.request({ origins }) : false;
    setOn(next);
    await chrome.storage.local.set({ [ALLOW_MUSIC_KEY]: next });
    if (next && !(await asked)) {
      setOn(false);
      await chrome.storage.local.set({ [ALLOW_MUSIC_KEY]: false });
    }
    await askWorker({ type: 'refresh' });
  };

  if (on === null) return null;
  return (
    <label className={style.music}>
      <input
        type="checkbox"
        checked={on}
        onChange={(event) => void change(event.target.checked)}
      />
      Allow music on YouTube
    </label>
  );
}
