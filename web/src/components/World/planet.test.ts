import { expect, it } from 'vitest';
import { BACK, facing, FRONT, HALF, isNear, sheepSpot, turnTo } from './planet';

it('knows which plot faces the person, also after many turns', () => {
    expect([0, -30, 30, -16, -14, 360, -750].map(facing)).toEqual([0, 1, 11, 1, 0, 0, 1]);
});

it('turns the short way', () => {
    expect(turnTo(0, 1)).toBe(-30);
    expect(turnTo(0, 11)).toBe(30);
    expect(turnTo(-330, 0)).toBe(-360);
    expect(turnTo(-720, 2)).toBe(-780);
});

it('sees neighbours across the start of the circle', () => {
    expect([11, 10, 9, 2, 3].map(plot => isNear(plot, 0))).toEqual([true, true, false, true, false]);
});

it('keeps every sheep inside its fence', () => {
    for (let index = 0; index < 500; index++) {
        const { degrees, radius } = sheepSpot(index);
        expect(Math.abs(degrees)).toBeLessThan(HALF);
        expect(radius).toBeGreaterThan(FRONT);
        expect(radius).toBeLessThan(BACK);
    }
});
