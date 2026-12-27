import { Sheep } from '@afk/shared/world';
import { SharedPlanet } from '@afk/shared/visits';
import { useMutation, useQuery } from '@tanstack/react-query';
import { KeyboardEvent, ReactNode, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Stars } from '../../components/Stars/Stars';
import { Planet } from '../../components/World/Planet';
import { PictureDialog } from '../../components/World/PictureDialog';
import { useTurning } from '../../components/World/useTurning';
import { useVisitsApi } from '../../services/world/useVisitsApi';
import { DashboardLayoutPage } from '../DashboardLayoutPage';
import forms from '../../common/css/forms.module.scss';
import style from '../../components/World/World.module.scss';

function VisitedPicture({
    planet,
    sheep,
    onClose,
}: {
    planet: string;
    sheep: Sheep;
    onClose: () => void;
}) {
    const { getSharedPicture, reportPicture } = useVisitsApi();
    const { data, isLoading, isError } = useQuery(
        ['sharedPicture', planet, sheep.id, sheep.createdAt],
        () => getSharedPicture(planet, sheep),
        { staleTime: 5 * 60_000, cacheTime: 0, retry: 1 }
    );
    const reporting = useMutation(() => reportPicture(planet, sheep));

    if (reporting.isSuccess)
        return (
            <PictureDialog
                note=''
                day=''
                message='Thank you. Nobody who visits can see this picture now.'
                onClose={onClose}
            />
        );
    return (
        <PictureDialog
            picture={data?.image}
            note={data?.note ?? ''}
            day={data?.day ?? ''}
            message={
                isLoading
                    ? 'Loading…'
                    : isError
                      ? 'Could not load this picture. Try again.'
                      : 'This picture is not here any more, or someone reported it.'
            }
            onClose={onClose}
        >
            {data && (
                <button
                    className={`${forms.button} ${forms.plain}`}
                    disabled={reporting.isLoading}
                    onClick={() =>
                        confirm(
                            'Report this picture as something that should not be here? It will be hidden from all visitors.'
                        ) && reporting.mutate()
                    }
                >
                    Report
                </button>
            )}
        </PictureDialog>
    );
}

function Visited({
    planet: { id, world },
    children,
}: {
    planet: SharedPlanet;
    /** More buttons for the panel. */
    children: ReactNode;
}) {
    const scene = useRef<HTMLDivElement>(null);
    const { plot, goTo, onPointerDown, wasDragged } = useTurning(scene);
    const [open, setOpen] = useState<Sheep | null>(null);
    const plots = world.fences.map(fence => fence.plot).sort((a, b) => a - b);
    const fence = world.fences.find(one => one.plot === plot);
    const count = world.sheep.filter(one => one.plot === plot).length;

    useEffect(() => {
        if (plots.length > 0) goTo(plots[0]);
    }, []);

    // Skips the empty plots, where a visitor can do nothing
    const next = () => goTo(plots.find(one => one > plot) ?? plots[0]);
    const previous = () =>
        goTo([...plots].reverse().find(one => one < plot) ?? plots[plots.length - 1]);

    const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'ArrowLeft') previous();
        if (event.key === 'ArrowRight') next();
    };

    return (
        <>
            <div
                ref={scene}
                className={style.turning}
                tabIndex={0}
                role='group'
                aria-label='Drag or use the arrow keys to turn the planet'
                onPointerDown={onPointerDown}
                onKeyDown={onKeyDown}
            >
                <Planet
                    world={world}
                    plot={plot}
                    label='The planet of someone else'
                    onSheep={sheep => wasDragged() || setOpen(sheep)}
                />
            </div>
            <section className={`${forms.panel} ${style.panel}`} aria-label='This planet'>
                <div className={style.heading}>
                    <button
                        className={`${forms.button} ${forms.plain}`}
                        aria-label='Previous fence'
                        onClick={previous}
                    >
                        «
                    </button>
                    <div aria-live='polite'>
                        <h2>{fence?.name ?? 'Nothing here'}</h2>
                        {fence && <p>{count === 1 ? '1 picture' : `${count} pictures`}</p>}
                    </div>
                    <button
                        className={`${forms.button} ${forms.plain}`}
                        aria-label='Next fence'
                        onClick={next}
                    >
                        »
                    </button>
                </div>
                {children}
            </section>
            {open && <VisitedPicture planet={id} sheep={open} onClose={() => setOpen(null)} />}
        </>
    );
}

export function VisitPage() {
    const { visitPlanet } = useVisitsApi();
    const last = useRef<string | null>(null);
    const { data, isFetching, isError, refetch } = useQuery(
        ['visit'],
        async () => {
            const planet = await visitPlanet(last.current);
            last.current = planet?.id ?? last.current;
            return planet;
        },
        // Stays until the person asks for another, and is a new one on each visit
        { staleTime: Infinity, cacheTime: 0, structuralSharing: false }
    );

    const buttons = (
        <div className={`${forms.row} ${style.buttons}`}>
            <button
                className={forms.button}
                disabled={isFetching}
                onClick={() => void refetch()}
            >
                Another planet
            </button>
            <Link className={`${forms.button} ${forms.plain}`} to='/world'>
                Go home
            </Link>
        </div>
    );
    const message = isFetching
        ? 'Looking for a planet…'
        : isError
          ? 'Could not find a planet. Try again.'
          : 'Nobody else has opened a fence yet. Open one of yours and be the first.';

    return (
        <DashboardLayoutPage>
            <div className={style.scene}>
                <Stars />
                <h1 className={style.title}>Visiting</h1>
                {data ? (
                    <Visited key={data.id} planet={data}>
                        {buttons}
                    </Visited>
                ) : (
                    <section className={`${forms.panel} ${style.panel}`} aria-label='This planet'>
                        <p role='status'>{message}</p>
                        {buttons}
                    </section>
                )}
            </div>
        </DashboardLayoutPage>
    );
}
