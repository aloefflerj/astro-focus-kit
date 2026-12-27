import { PointerEvent, RefObject, useEffect, useRef, useState } from 'react';
import { facing, PLOT, turnTo } from './planet';

const SETTLE_MS = 550;
/** Less than this is a click and not a drag. */
const CLICK_PX = 6;

/**
 * Turns everything in `scene` that is marked with `data-turns`. This doesn't
 * go through React, which only hears when another plot faces the person.
 */
export function useTurning(scene: RefObject<HTMLElement>) {
    const angle = useRef(0);
    const frame = useRef(0);
    const stopDrag = useRef(() => {});
    const dragged = useRef(false);
    const [plot, setPlot] = useState(0);

    const turn = (to: number) => {
        angle.current = to;
        scene.current
            ?.querySelectorAll('[data-turns]')
            .forEach(part => part.setAttribute('transform', `rotate(${to.toFixed(3)})`));
        setPlot(facing(to));
    };

    const settle = (to: number) => {
        cancelAnimationFrame(frame.current);
        if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
            return turn(to);
        const from = angle.current;
        let start: number | undefined;
        const next = (now: number) => {
            start ??= now;
            const part = Math.min(1, (now - start) / SETTLE_MS);
            turn(from + (to - from) * (1 - (1 - part) ** 3));
            if (part < 1) frame.current = requestAnimationFrame(next);
        };
        frame.current = requestAnimationFrame(next);
    };

    useEffect(
        () => () => {
            cancelAnimationFrame(frame.current);
            stopDrag.current();
        },
        []
    );

    const onPointerDown = (event: PointerEvent) => {
        dragged.current = false;
        if (event.button !== 0 || !event.isPrimary) return;
        cancelAnimationFrame(frame.current);
        stopDrag.current();
        const planet = scene.current?.querySelector('svg')?.clientWidth || 2000;
        const perPixel = 360 / (Math.PI * planet);
        const { clientX: startX, pointerId } = event;
        const startAngle = angle.current;
        let last = { x: startX, at: event.timeStamp };
        let speed = 0;

        const move = (now: globalThis.PointerEvent) => {
            if (now.pointerId !== pointerId) return;
            const distance = now.clientX - startX;
            if (!dragged.current && Math.abs(distance) < CLICK_PX) return;
            dragged.current = true;
            const time = Math.max(1, now.timeStamp - last.at);
            speed = 0.6 * speed + (0.4 * (now.clientX - last.x)) / time;
            last = { x: now.clientX, at: now.timeStamp };
            turn(startAngle + distance * perPixel);
        };
        const end = (now: globalThis.PointerEvent) => {
            if (now.pointerId !== pointerId) return;
            stopDrag.current();
            // A quick flick goes on for a while, and it always stops at a plot
            const flick =
                now.timeStamp - last.at < 80 ? speed * 260 * perPixel : 0;
            const further = Math.max(-PLOT, Math.min(PLOT, flick));
            settle(Math.round((angle.current + further) / PLOT) * PLOT);
            // The click comes right after this
            setTimeout(() => (dragged.current = false));
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', end);
        window.addEventListener('pointercancel', end);
        stopDrag.current = () => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', end);
            window.removeEventListener('pointercancel', end);
            stopDrag.current = () => {};
        };
    };

    return {
        /** The plot that faces the person. */
        plot,
        onPointerDown,
        /** For clicks: whether the pointer was turning the planet instead. */
        wasDragged: () => dragged.current,
        goTo: (to: number) => settle(turnTo(angle.current, to)),
    };
}
