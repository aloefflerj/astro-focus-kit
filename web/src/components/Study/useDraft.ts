import { useRef, useState } from 'react';

interface Draft {
    /** The saved answers that it began from. */
    from: string[];
    now: string[];
}

const same = (a: string[], b: string[]) =>
    a.length === b.length && a.every((text, i) => text === b[i]);

function read(key: string, length: number): Draft | null {
    const fits = (list: unknown) =>
        Array.isArray(list) &&
        list.length === length &&
        list.every(text => typeof text === 'string');
    try {
        const draft = JSON.parse(localStorage.getItem(key) ?? 'null');
        return fits(draft?.from) && fits(draft?.now) ? draft : null;
    } catch {
        return null;
    }
}

/**
 * Answers that aren't saved yet stay in this browser, so that closing the page
 * loses nothing. The router can't ask before leaving.
 */
export function useDraft(uid: string, lessonId: string, saved: string[]) {
    const key = `study-draft-${uid}-${lessonId}`;
    const [draft, setDraft] = useState(() => read(key, saved.length));
    // A save can end after the page is gone, when the state no longer changes
    const latest = useRef(draft);

    const keep = (next: Draft | null) => {
        latest.current = next;
        setDraft(next);
        try {
            if (next) localStorage.setItem(key, JSON.stringify(next));
            else localStorage.removeItem(key);
        } catch {
            // Full or turned off: it is still on the page
        }
    };

    const answers = draft?.now ?? saved;
    const changed = !same(answers, saved);

    return {
        answers,
        changed,
        /** Saved on another device or tab after this draft began. */
        conflict: changed && draft !== null && !same(draft.from, saved),
        change: (index: number, text: string) =>
            keep({
                from: draft?.from ?? saved,
                now: answers.map((old, i) => (i === index ? text : old)),
            }),
        discard: () => keep(null),
        keepMine: () => keep({ from: saved, now: answers }),
        /** After saving. What was typed since then stays. */
        clear(sent: string[]) {
            const now = (read(key, sent.length) ?? latest.current)?.now;
            keep(now && !same(now, sent) ? { from: sent, now } : null);
        },
    };
}
