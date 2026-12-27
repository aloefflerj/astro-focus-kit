import { Fence, MAX_FENCES, Sheep, World } from '@afk/shared/world';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyboardEvent, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AddForm } from '../../components/AddForm/AddForm';
import { Stars } from '../../components/Stars/Stars';
import { AddPicture } from '../../components/World/AddPicture';
import { Picture } from '../../components/World/Picture';
import { Planet } from '../../components/World/Planet';
import { useSharing } from '../../components/World/useSharing';
import { useTurning } from '../../components/World/useTurning';
import { useWorldApi } from '../../services/world/useWorldApi';
import { DashboardLayoutPage } from '../DashboardLayoutPage';
import forms from '../../common/css/forms.module.scss';
import style from '../../components/World/World.module.scss';

const NOTHING: World = { fences: [], sheep: [] };

export function WorldPage() {
    const queryClient = useQueryClient();
    const { getWorld, addFence, renameFence, openFence, deleteFence } = useWorldApi();
    const { data, isLoading, isError } = useQuery(['world'], getWorld, {
        // Each sheep is a read of the free quota
        staleTime: 5 * 60_000,
    });
    const sharing = useSharing(data);
    const world = data ?? NOTHING;
    const scene = useRef<HTMLDivElement>(null);
    const { plot, goTo, onPointerDown, wasDragged } = useTurning(scene);
    const [open, setOpen] = useState<Sheep | null>(null);
    const [adding, setAdding] = useState(false);
    const [renaming, setRenaming] = useState<number | null>(null);
    const [arriving, setArriving] = useState<number | null>(null);
    const onSettled = () => queryClient.invalidateQueries(['world']);
    const deleting = useMutation(deleteFence, { onSettled });
    const opening = useMutation((open: boolean) => openFence(plot, open), { onSettled });

    const fence = world.fences.find(one => one.plot === plot);
    const count = world.sheep.filter(one => one.plot === plot).length;
    const turnBy = (plots: number) => goTo((plot + plots + MAX_FENCES) % MAX_FENCES);

    const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'ArrowLeft') turnBy(-1);
        if (event.key === 'ArrowRight') turnBy(1);
    };

    const setOpenFence = ({ name, open }: Fence) => {
        const ask =
            `Open "${name}" to visitors? Anyone with an account may land on your planet and see ` +
            'its name and its pictures, with their notes and days. They never see who you are.';
        if (open || confirm(ask)) opening.mutate(!open);
    };

    const renderFence = (name: string) => (
        <>
            {renaming === plot && (
                <AddForm
                    key={plot}
                    label='New name'
                    button='Rename'
                    maxLength={40}
                    queryKey='world'
                    initial={name}
                    onSave={text => renameFence(plot, text)}
                    onSaved={() => setRenaming(null)}
                />
            )}
            <div className={`${forms.row} ${style.buttons}`}>
                <button className={forms.button} onClick={() => setAdding(true)}>
                    Add picture
                </button>
                <button
                    className={`${forms.button} ${forms.plain}`}
                    aria-expanded={renaming === plot}
                    onClick={() => setRenaming(renaming === plot ? null : plot)}
                >
                    Rename
                </button>
                <button
                    className={`${forms.button} ${forms.plain}`}
                    disabled={deleting.isLoading}
                    onClick={() =>
                        confirm(
                            count === 0
                                ? `Delete "${name}"?`
                                : `Delete "${name}" and its ${count} picture(s)? Astro keeps no other copy.`
                        ) && deleting.mutate(plot)
                    }
                >
                    Delete
                </button>
            </div>
        </>
    );

    return (
        <DashboardLayoutPage loading={isLoading}>
            <div className={style.scene}>
                <Stars />
                <h1 className={style.title}>World</h1>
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
                        arriving={arriving}
                        onPlot={to => wasDragged() || goTo(to)}
                        onSheep={sheep => wasDragged() || setOpen(sheep)}
                    />
                </div>
                <section className={`${forms.panel} ${style.panel}`} aria-label='This plot'>
                    <div className={style.heading}>
                        <button
                            className={`${forms.button} ${forms.plain}`}
                            aria-label='Turn left'
                            onClick={() => turnBy(-1)}
                        >
                            «
                        </button>
                        <div aria-live='polite'>
                            <h2>{fence?.name ?? 'Empty plot'}</h2>
                            {fence && <p>{count === 1 ? '1 picture' : `${count} pictures`}</p>}
                            {fence && (
                                <label className={style.open}>
                                    <input
                                        type='checkbox'
                                        checked={fence.open}
                                        disabled={opening.isLoading}
                                        onChange={() => setOpenFence(fence)}
                                    />
                                    Open to visitors
                                </label>
                            )}
                        </div>
                        <button
                            className={`${forms.button} ${forms.plain}`}
                            aria-label='Turn right'
                            onClick={() => turnBy(1)}
                        >
                            »
                        </button>
                    </div>
                    {sharing.state === 'failed' && (
                        <p role='alert'>
                            Could not update what visitors see.{' '}
                            <button className={style.retry} onClick={sharing.retry}>
                                Try again
                            </button>
                        </p>
                    )}
                    {isError && <p>Could not load your planet. Refresh the page to try again.</p>}
                    {data &&
                        (fence ? (
                            renderFence(fence.name)
                        ) : (
                            <AddForm
                                key={plot}
                                label='Put a fence here, for example Drawings'
                                button='Build'
                                maxLength={40}
                                queryKey='world'
                                onSave={name => addFence(plot, name)}
                            />
                        ))}
                </section>
                <Link className={`${forms.button} ${style.visit}`} to='/world/visit'>
                    Visit a planet
                </Link>
                {open && <Picture sheep={open} onClose={() => setOpen(null)} />}
                {adding && fence && (
                    <AddPicture
                        plot={plot}
                        fence={fence.name}
                        onAdded={id => {
                            setArriving(id);
                            setAdding(false);
                        }}
                        onClose={() => setAdding(false)}
                    />
                )}
            </div>
        </DashboardLayoutPage>
    );
}
