import { MAX_FENCES, Sheep, World } from '@afk/shared/world';
import { KeyboardEvent, memo, ReactNode } from 'react';
import arches from '../../assets/img/archesPattern.png';
import { usePartner } from '../../services/team/usePartner';
import { standing } from '../Team/portraits';
import {
    BACK,
    chance,
    FRONT,
    GROUND,
    HALF,
    isNear,
    place,
    PLOT,
    point,
    points,
    ragged,
    RADIUS,
    sheepSize,
    sheepSpot,
} from './planet';
import { SheepDrawing } from './SheepDrawing';
import { Tree } from './Tree';
import style from './World.module.scss';

const INK = '#2e2d40';
const plots = [...Array(MAX_FENCES).keys()];

/** Something in the drawing that works as a button. */
function Clickable({
    label,
    className,
    transform,
    reachable,
    onClick,
    children,
}: {
    label: string;
    className: string;
    transform?: string;
    reachable: boolean;
    onClick: () => void;
    children: ReactNode;
}) {
    const onKeyDown = (event: KeyboardEvent) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onClick();
    };
    return (
        <g
            role='button'
            aria-label={label}
            tabIndex={reachable ? 0 : -1}
            className={className}
            transform={transform}
            onClick={onClick}
            onKeyDown={onKeyDown}
        >
            {children}
        </g>
    );
}

const Rail = memo(function Rail({ radius, seed }: { radius: number; seed: number }) {
    const wobble = { step: 3, height: 9, seed };
    const rail = (height: number, shift: number) =>
        points([
            ...ragged(radius + height, -HALF, HALF, { ...wobble, seed: seed + shift }),
            point(radius + height, HALF),
        ]);
    return (
        <g strokeLinejoin='round' strokeLinecap='round' fill='none' pointerEvents='none'>
            {[rail(32, 0), rail(15, 40)].map(line => (
                <g key={line}>
                    <polyline points={line} stroke={INK} strokeWidth='13' />
                    <polyline points={line} stroke='#f09a82' strokeWidth='6' />
                </g>
            ))}
            {[...Array(9).keys()].map(i => {
                const lean = (chance(seed + i) - 0.5) * 9;
                const top = -46 - chance(seed + i + 20) * 14;
                return (
                    <polygon
                        key={i}
                        transform={place(radius, -HALF + (i * HALF) / 4)}
                        points={`-6,5 ${-7 + lean},${top + 8} ${lean},${top} ${8 + lean},${top + 6} 7,4`}
                        fill='#f0c8ac'
                        stroke={INK}
                        strokeWidth='3.5'
                    />
                );
            })}
        </g>
    );
});

const Yard = memo(function Yard({ seed }: { seed: number }) {
    const edge = { step: 2.4, height: 14, seed };
    return (
        <polygon
            points={points([
                ...ragged(BACK - 2, -HALF - 0.4, HALF + 0.4, edge),
                ...ragged(FRONT - 4, -HALF - 0.4, HALF + 0.4, edge).reverse(),
            ])}
            fill='#abe0bc'
        />
    );
});

function Sign({ name }: { name: string }) {
    const text = name.length > 20 ? `${name.slice(0, 19)}…` : name;
    const half = Math.max(48, text.length * 7.4 + 20);
    return (
        <g transform={place(FRONT, 0)} pointerEvents='none'>
            <polygon
                points={`${-half},-38 ${-half * 0.4},-43 ${half * 0.5},-39 ${half + 5},-42 ${half},-20 ${half + 3},2 ${half * 0.2},-1 ${-half * 0.6},4 ${-half - 4},0 ${-half + 3},-19`}
                fill='#f5de7d'
                stroke={INK}
                strokeWidth='3.5'
                strokeLinejoin='round'
            />
            <text className={style.signText} y='-11' textAnchor='middle'>
                {text}
            </text>
        </g>
    );
}

/** `sheep` comes in the order they were added. */
export function Planet({
    world,
    plot: front,
    arriving,
    label = 'Your planet',
    onPlot,
    onSheep,
}: {
    world: World;
    plot: number;
    /** The sheep that was just added, which walks in. */
    arriving?: number | null;
    label?: string;
    /** Without it, empty plots have no sign. */
    onPlot?: (plot: number) => void;
    onSheep: (sheep: Sheep) => void;
}) {
    const near = plots.filter(plot => isNear(plot, front));
    // Of who is looking, who also takes the partner along on visits
    const partner = usePartner();

    const renderFence = (plot: number, name: string) => {
        const sheep = world.sheep.filter(one => one.plot === plot);
        const size = sheepSize(sheep.length);
        const spots = sheep
            .map((one, index) => ({ one, ...sheepSpot(index) }))
            .sort((a, b) => b.radius - a.radius);
        return (
            <g className={sheep.length > 60 ? style.still : undefined}>
                <Yard seed={plot * 100 + 5} />
                <Rail radius={BACK} seed={plot * 100} />
                {spots.map(({ one, degrees, radius }) => (
                    <Clickable
                        key={`${one.id} ${one.createdAt}`}
                        label={[one.note || 'Picture', one.day].filter(Boolean).join(', ')}
                        className={`${style.sheep} ${one.id === arriving ? style.arriving : ''}`}
                        transform={`${place(radius, degrees)} scale(${(chance(one.id) < 0.5 ? -size : size).toFixed(3)} ${size.toFixed(3)})`}
                        reachable={plot === front}
                        onClick={() => onSheep(one)}
                    >
                        <SheepDrawing seed={one.id * 31 + (one.createdAt % 99991)} />
                    </Clickable>
                ))}
                <Rail radius={FRONT} seed={plot * 100 + 60} />
                <Sign name={name} />
            </g>
        );
    };

    const renderEmpty = (plot: number) => (
        <Clickable
            label='Empty plot'
            className={style.empty}
            transform={place(BACK - 90, 0)}
            reachable={false}
            onClick={() => onPlot?.(plot)}
        >
            <polygon points='-90,14 -58,-8 -10,-14 44,-9 92,10 58,28 4,32 -52,27' fill='#abe0bc' />
            <g stroke={INK} strokeWidth='3.5' strokeLinejoin='round' strokeLinecap='round'>
                <polygon points='-6,12 -8,-50 6,-52 7,12' fill='#f0c8ac' />
                <polygon points='-36,-84 4,-90 38,-82 35,-60 40,-42 -2,-39 -39,-44 -33,-64' fill='#f5de7d' />
                <path d='M-1 -78L1 -51M-14 -64L15 -66' strokeWidth='6' />
            </g>
        </Clickable>
    );

    return (
        <svg className={style.planet} viewBox='-1000 -1000 2000 2000' role='group' aria-label={label}>
            <defs>
                <pattern id='arches' width='103' height='23' patternUnits='userSpaceOnUse'>
                    <image href={arches} width='103' height='23' />
                </pattern>
            </defs>
            <g data-turns>
                <polygon points={GROUND} fill='#94cea7' />
                <polygon points={GROUND} fill='url(#arches)' />
                {near.map(plot => (
                    <g key={plot} transform={place(RADIUS - 16, (plot + 0.5) * PLOT)} pointerEvents='none'>
                        <Tree index={plot} />
                    </g>
                ))}
            </g>
            {partner && (
                <image
                    href={standing[partner]}
                    x='-125'
                    y={-RADIUS - 192}
                    width='250'
                    height='250'
                    pointerEvents='none'
                />
            )}
            <g data-turns>
                {near.map(plot => {
                    const fence = world.fences.find(one => one.plot === plot);
                    return (
                        <g key={plot} transform={`rotate(${plot * PLOT})`}>
                            {fence
                                ? renderFence(plot, fence.name)
                                : onPlot && renderEmpty(plot)}
                        </g>
                    );
                })}
            </g>
        </svg>
    );
}
