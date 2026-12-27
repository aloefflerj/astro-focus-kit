import { MAX_FENCES } from '@afk/shared/world';

/** The drawing's units: about one pixel each on a computer. */
export const RADIUS = 1000;
/** Degrees from one plot to the next. */
export const PLOT = 360 / MAX_FENCES;
/** Half of a fence, in degrees. */
export const HALF = 10;
export const BACK = RADIUS - 74;
export const FRONT = RADIUS - 262;

export type Point = [x: number, y: number];

/** Always the same number from 0 to 1 for the same input. */
export function chance(seed: number): number {
    let n = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b);
    n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35);
    return ((n ^ (n >>> 16)) >>> 0) / 2 ** 32;
}

export function point(radius: number, degrees: number): Point {
    const angle = (degrees * Math.PI) / 180;
    return [radius * Math.sin(angle), -radius * Math.cos(angle)];
}

export const points = (list: Point[]) =>
    list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

/** Puts something on the planet, standing up. */
export const place = (radius: number, degrees: number) =>
    `rotate(${degrees.toFixed(2)}) translate(0 ${(-radius).toFixed(1)})`;

/** Straight pieces of uneven length, like the ground of the quotes page. */
export function ragged(
    radius: number,
    from: number,
    to: number,
    { step, height, seed }: { step: number; height: number; seed: number }
): Point[] {
    const line: Point[] = [];
    let degrees = from;
    for (let i = 0; degrees < to; i++) {
        line.push(point(radius + (chance(seed + i * 2) - 0.5) * height, degrees));
        degrees += step * (0.5 + chance(seed + i * 2 + 1));
    }
    return line;
}

export const GROUND = points(
    ragged(RADIUS, 0, 359, { step: 4, height: 40, seed: 7 })
);

/** The plot that faces the person when the planet is turned this much. */
export const facing = (angle: number) =>
    (((Math.round(-angle / PLOT) % MAX_FENCES) + MAX_FENCES) % MAX_FENCES);

/** How far to turn, going the short way, until a plot faces the person. */
export function turnTo(angle: number, plot: number): number {
    const difference = (((-plot * PLOT - angle) % 360) + 540) % 360 - 180;
    return angle + difference;
}

/** Whether any of a plot can be on screen while another one faces the person. */
export function isNear(plot: number, other: number): boolean {
    const distance = Math.abs(plot - other);
    return Math.min(distance, MAX_FENCES - distance) <= 2;
}

/** They get smaller when there are many, so that each one can be seen. */
export const sheepSize = (count: number) =>
    Math.min(0.8, Math.max(0.2, 2.3 / Math.sqrt(count)));

/** Spreads sheep evenly, and leaves them where they are when more arrive. */
export function sheepSpot(index: number) {
    const across = (0.5 + (index + 1) * 0.618) % 1;
    const deep = (0.5 + (index + 1) * 0.7549) % 1;
    return {
        degrees: (across - 0.5) * 2 * (HALF - 1.8),
        radius: BACK - 52 - deep * (BACK - FRONT - 74),
    };
}
