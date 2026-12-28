import { KeyboardEvent, useState } from 'react';

/** One tab stop for a whole chart: the arrows go through its marks, and their text is read out. */
export function usePick(
    count: number,
    describe: (index: number) => string,
    /** How far up and down go. */
    step = 1
) {
    const [picked, setPicked] = useState<number | null>(null);
    const last = count - 1;
    // What was picked can be gone when the data changes
    const index = picked === null || picked > last ? null : picked;

    const onKeyDown = (event: KeyboardEvent) => {
        const moves: Record<string, number> = {
            ArrowLeft: -step,
            ArrowRight: step,
            ArrowUp: -1,
            ArrowDown: 1,
            Home: -count,
            End: count,
        };
        const move = moves[event.key];
        if (move === undefined) return;
        event.preventDefault();
        setPicked(Math.min(last, Math.max(0, (index ?? last) + move)));
    };

    return {
        picked: index,
        setPicked,
        text: index === null ? null : describe(index),
        slider: {
            role: 'slider',
            tabIndex: 0,
            'aria-valuemin': 0,
            'aria-valuemax': last,
            'aria-valuenow': index ?? last,
            'aria-valuetext': describe(index ?? last),
            onKeyDown,
        },
    };
}
