import { memo } from 'react';
import { chance } from './planet';
import style from './World.module.scss';

const INK = '#2e2d40';
const PURPLE = '#5e5bb7';
const LAVENDER = '#dcdcf8';
const YELLOW = '#e9cd62';

const WOOL = [LAVENDER, '#f0c8ac', '#f5de7d', '#f1e6d4', '#f09a82', '#8f9ce0'];

// Where the body ends and the head begins
const BODIES = [
    {
        wool: '-38,-20 -46,-37 -34,-45 -33,-61 -16,-57 -6,-71 8,-60 23,-67 28,-52 41,-45 34,-32 41,-19 22,-13 6,-19 -10,-11 -24,-18',
        head: [32, -48],
    },
    {
        wool: '-25,-13 -35,-29 -25,-43 -33,-59 -20,-73 -24,-89 -4,-99 5,-88 20,-93 21,-74 33,-61 23,-46 32,-29 23,-13 6,-19 -10,-11',
        head: [20, -70],
    },
    {
        wool: '-50,-19 -58,-33 -44,-43 -37,-55 -22,-47 -10,-59 6,-49 20,-59 32,-47 47,-43 43,-28 51,-17 30,-13 12,-19 -8,-12 -30,-18',
        head: [44, -46],
    },
] as const;

const LEGS = [
    // Short ones
    { lift: 0, draw: 'M-22 -18L-24 0M-8 -16L-7 0M10 -18L9 0M24 -18L27 0' },
    // Stilts with knees
    { lift: 30, draw: 'M-22 -46L-30 -26L-21 0M-6 -44L-10 -22L-7 0M10 -46L17 -24L9 0M24 -46L33 -28L26 0' },
    // Two, like someone who is late
    { lift: 12, draw: 'M-12 -28L-22 -12L-14 0L-4 0M12 -30L8 -12L20 0L30 0' },
];

function Star({ x, y, size }: { x: number; y: number; size: number }) {
    return (
        <polygon
            points='0,-10 3,-3 10,-3 5,2 7,10 0,5 -7,9 -5,2 -10,-4 -3,-3'
            transform={`translate(${x} ${y}) scale(${size})`}
            fill={YELLOW}
        />
    );
}

/** Yellow, with the lying pupils of the wizard, who got them from a goat. */
export function Eye({ x, y, r }: { x: number; y: number; r: number }) {
    return (
        <>
            <circle cx={x} cy={y} r={r} fill={YELLOW} />
            <path
                d={`M${x - r * 0.5} ${y - r * 0.05}q${r * 0.5} ${r * 0.4} ${r} 0`}
                fill='none'
                strokeWidth={r * 0.45}
            />
        </>
    );
}

const HEADWEAR = [
    null,
    // Curled horns
    <path
        key='curls'
        d='M-8 -18C-26 -34 -34 -10 -20 -8C-12 -8 -14 -18 -20 -17M14 -20C30 -38 42 -14 28 -10C20 -9 20 -19 26 -19'
        fill='none'
        strokeWidth='5'
    />,
    // Antlers that grew stars
    <g key='antlers'>
        <path d='M-4 -18L-12 -36L-24 -42M-12 -36L-8 -50M12 -20L20 -38L16 -52M20 -38L33 -43' fill='none' strokeWidth='4' />
        <Star x={-26} y={-44} size={0.7} />
        <Star x={-7} y={-54} size={0.8} />
        <Star x={16} y={-56} size={0.7} />
        <Star x={35} y={-46} size={0.8} />
    </g>,
    // A moon
    <path key='moon' d='M-10 -20C-24 -44 4 -58 18 -46C4 -48 -6 -36 4 -22Z' fill={YELLOW} />,
    // The wizard's old hat
    <polygon key='hat' points='-17,-15 -6,-26 -3,-45 -14,-56 6,-55 18,-40 17,-26 27,-19 6,-21' fill={PURPLE} />,
    // One long thought
    <g key='thought'>
        <path d='M4 -20C-4 -34 14 -40 5 -54' fill='none' strokeWidth='3.5' />
        <Star x={5} y={-60} size={1.1} />
    </g>,
];

const EYES = [
    <g key='two'><Eye x={-7} y={-12} r={9} /><Eye x={14} y={-13} r={10} /></g>,
    <g key='one'><Eye x={4} y={-14} r={14} /></g>,
    <g key='three'><Eye x={-9} y={-9} r={8} /><Eye x={14} y={-11} r={9} /><Eye x={2} y={-24} r={8} /></g>,
    <g key='odd'><Eye x={-7} y={-11} r={6} /><Eye x={13} y={-15} r={13} /></g>,
];

const ON_BACK = [
    null,
    null,
    null,
    <g key='mushroom'>
        <polygon points='-6,2 -4,-14 5,-14 6,2' fill='#f1e6d4' />
        <polygon points='-19,-12 -13,-25 1,-31 14,-25 20,-11 2,-14' fill='#f09a82' />
    </g>,
    <g key='flower'>
        <path d='M0 2C-6 -8 4 -14 -1 -24' fill='none' strokeWidth='3.5' />
        <Eye x={-1} y={-30} r={8} />
    </g>,
];

const pick = <T,>(from: readonly T[], seed: number) =>
    from[Math.floor(chance(seed) * from.length)];

/** A sheep of this world. The same seed always gives the same one. */
export const SheepDrawing = memo(function SheepDrawing({ seed }: { seed: number }) {
    const wool = pick(WOOL, seed + 1);
    const body = pick(BODIES, seed + 2);
    const legs = pick(LEGS, seed + 3);
    const face = pick([LAVENDER, LAVENDER, PURPLE, '#f1e6d4'].filter(c => c !== wool), seed + 4);
    const nose = 0.85 + chance(seed + 5) * 0.55;
    const [x, y] = body.head;

    return (
        <g
            className={style.sheepBody}
            style={{ animationDelay: `${-chance(seed + 6) * 4}s` }}
            stroke={INK}
            strokeWidth='3.5'
            strokeLinejoin='round'
            strokeLinecap='round'
        >
            <path d={legs.draw} fill='none' strokeWidth='6' />
            <g transform={`translate(0 ${-legs.lift})`}>
                <g transform={`translate(${-x * 0.4} ${y - 8})`}>{pick(ON_BACK, seed + 7)}</g>
                <polygon className={style.wool} points={body.wool} fill={wool} />
                <path d='M-24 -34l8 4l7 -5M2 -30l8 5l7 -4M-8 -48l7 4l7 -4' fill='none' strokeWidth='2.5' opacity='0.45' />
                <g transform={`translate(${x} ${y})`}>
                    {pick(HEADWEAR, seed + 8)}
                    <polygon points='-10,-10 -27,-6 -31,9 -20,7 -9,0' fill={wool} />
                    <polygon points='17,-10 33,-9 38,5 27,5 16,0' fill={wool} />
                    <g transform={`scale(1 ${nose.toFixed(2)})`}>
                        <path d='M-6 -10C2 -20 15 -16 15 0C15 17 8 33 -3 32C-16 30 -14 6 -6 -10Z' fill={face} />
                    </g>
                    {pick(EYES, seed + 9)}
                </g>
            </g>
        </g>
    );
});
