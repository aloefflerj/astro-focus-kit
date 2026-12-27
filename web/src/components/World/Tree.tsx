import { memo } from 'react';
import { chance } from './planet';
import { Eye } from './SheepDrawing';

const INK = '#2e2d40';
const PURPLE = '#5e5bb7';
const DARK = '#4a478f';

const TREES = [
    // A hat that somebody planted
    <g key='hat'>
        <polygon points='-9,6 -5,-34 -12,-62 7,-64 9,-30 13,6' fill={INK} />
        <polygon points='-70,-46 -34,-66 -28,-112 -8,-152 -22,-186 14,-196 47,-172 34,-160 26,-118 38,-70 74,-54 30,-44 -4,-50 -36,-40' fill={PURPLE} />
        <polygon points='-34,-66 -30,-82 4,-76 35,-86 38,-70 4,-60' fill='#e9cd62' />
        <path d='M47 -172L50 -150' fill='none' />
        <polygon points='50,-153 54,-143 64,-142 56,-135 59,-124 50,-130 41,-124 44,-135 36,-142 46,-143' fill='#e9cd62' />
    </g>,
    // It watches the sheep
    <g key='eyes'>
        <polygon points='-10,6 -4,-40 -20,-66 -8,-72 2,-52 16,-76 26,-68 10,-38 14,6' fill={INK} />
        <polygon points='-52,-72 -74,-96 -58,-118 -66,-146 -36,-156 -22,-182 8,-170 34,-184 46,-156 70,-144 58,-116 72,-90 44,-74 18,-82 -10,-68 -30,-80' fill={PURPLE} />
        <Eye x={-30} y={-116} r={15} />
        <Eye x={22} y={-138} r={19} />
        <Eye x={34} y={-98} r={11} />
        <Eye x={-10} y={-150} r={9} />
    </g>,
    // Half willow, half octopus
    <g key='arms'>
        <polygon points='-12,6 -7,-50 -12,-96 12,-98 9,-46 15,6' fill={INK} />
        <polygon points='-62,-96 -80,-54 -102,-16 -88,-20 -70,-28 -48,-74 -42,-40 -52,-14 -36,-8 -26,-38 -22,-84 24,-86 30,-46 24,-20 40,-12 46,-42 44,-78 66,-44 60,-14 82,-26 100,-12 78,-62 62,-100 48,-140 14,-164 -22,-158 -52,-134' fill={PURPLE} />
        <path d='M-34 -112C-30 -130 -16 -140 -2 -142M34 -104L26 -122' fill='none' stroke={DARK} strokeWidth='6' />
    </g>,
];

/** Trees as odd as whoever lives here. */
export const Tree = memo(function Tree({ index }: { index: number }) {
    const size = 0.72 + chance(index + 50) * 0.35;
    const side = chance(index + 80) < 0.5 ? -1 : 1;
    return (
        <g
            transform={`scale(${(size * side).toFixed(2)} ${size.toFixed(2)})`}
            stroke={INK}
            strokeWidth='4'
            strokeLinejoin='round'
            strokeLinecap='round'
        >
            {TREES[index % TREES.length]}
        </g>
    );
});
