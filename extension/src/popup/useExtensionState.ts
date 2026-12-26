import {
  SIGNED_OUT,
  STATE_KEY,
  type ExtensionState,
} from '@afk/shared/messages';
import { useEffect, useState } from 'react';

/** The state stored by the background worker, or null while it loads. */
export function useExtensionState(): ExtensionState | null {
  const [state, setState] = useState<ExtensionState | null>(null);

  useEffect(() => {
    const show = (stored: unknown) =>
      setState((stored as ExtensionState) ?? SIGNED_OUT);
    const onChanged = (
      changes: { [key: string]: chrome.storage.StorageChange },
      area: string
    ) => {
      if (area === 'local' && changes[STATE_KEY])
        show(changes[STATE_KEY].newValue);
    };

    chrome.storage.onChanged.addListener(onChanged);
    void chrome.storage.local
      .get(STATE_KEY)
      .then((stored) => show(stored[STATE_KEY]));
    return () => chrome.storage.onChanged.removeListener(onChanged);
  }, []);

  return state;
}
