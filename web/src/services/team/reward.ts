import { earn, Earned, Finished } from '@afk/shared/team';
import { queryClient } from '../../common/utils/queryClient';
import { db } from '../../config/firebase';

let news: Earned | null = null;
const listeners = new Set<() => void>();

function tell(next: Earned | null) {
    news = next;
    listeners.forEach(listener => listener());
}

/** What the partner just gained or gave back, for `XpNews`. */
export const xpNews = {
    subscribe: (listener: () => void) => {
        listeners.add(listener);
        return () => void listeners.delete(listener);
    },
    get: () => news,
    clear: () => tell(null),
};

// One at a time, so that a quick tick and untick arrive in that order
let last: Promise<void> = Promise.resolve();

/**
 * The tick is already saved, so a failure here only loses the XP. Null leaves
 * the XP as it is.
 */
export function reward(
    uid: string,
    finished: Finished,
    done: boolean | (() => Promise<boolean | null>)
) {
    last = last.then(async () => {
        try {
            const isDone = typeof done === 'function' ? await done() : done;
            if (isDone === null) return;
            const earned = await earn(db, uid, finished, isDone);
            if (!earned) return;
            tell(earned);
            await queryClient.invalidateQueries(['team']);
        } catch (error) {
            console.error('Could not save the XP', error);
        }
    });
    return last;
}
