import { useState } from 'react';

function read(key: string, length: number): string[] | null {
    try {
        const draft: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
        const fits =
            Array.isArray(draft) &&
            draft.length === length &&
            draft.every(answer => typeof answer === 'string');
        return fits ? draft : null;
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
    const answers = draft ?? saved;

    return {
        answers,
        changed: draft !== null,
        change(index: number, text: string) {
            const next = answers.map((old, i) => (i === index ? text : old));
            setDraft(next);
            try {
                localStorage.setItem(key, JSON.stringify(next));
            } catch {
                // Full or turned off: it is still on the page
            }
        },
        /** After saving. What was typed since then stays. */
        clear(sent: string[]) {
            setDraft(now => {
                if (now && now.some((answer, i) => answer !== sent[i])) return now;
                localStorage.removeItem(key);
                return null;
            });
        },
    };
}
