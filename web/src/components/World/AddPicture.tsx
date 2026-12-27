import { MAX_SHEEP, WorldFullError } from '@afk/shared/world';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import moment from 'moment';
import { FormEvent, useEffect, useState } from 'react';
import { shrinkPicture } from '../../common/utils/shrinkPicture';
import { useWorldApi } from '../../services/world/useWorldApi';
import forms from '../../common/css/forms.module.scss';
import { Dialog } from './Dialog';
import style from './World.module.scss';

export function AddPicture({
    plot,
    fence,
    onAdded,
    onClose,
}: {
    plot: number;
    fence: string;
    onAdded: (id: number) => void;
    onClose: () => void;
}) {
    const queryClient = useQueryClient();
    const { addSheep } = useWorldApi();
    const [picture, setPicture] = useState<{ blob: Blob; url: string }>();
    const [problem, setProblem] = useState('');
    const [note, setNote] = useState('');
    const [day, setDay] = useState(moment().format('YYYY-MM-DD'));

    useEffect(() => () => {
        if (picture) URL.revokeObjectURL(picture.url);
    }, [picture]);

    const choosing = useMutation(shrinkPicture, {
        onSuccess: blob => setPicture({ blob, url: URL.createObjectURL(blob) }),
        onError: () => setProblem('Astro could not open that file. Try a photo, PNG or JPG.'),
    });

    const saving = useMutation(
        async (blob: Blob) =>
            addSheep({
                plot,
                note: note.trim(),
                day,
                picture: new Uint8Array(await blob.arrayBuffer()),
            }),
        {
            onSuccess: async id => {
                await queryClient.invalidateQueries(['world']);
                onAdded(id);
            },
            onError: error =>
                setProblem(
                    error instanceof WorldFullError
                        ? `Your planet is full: it holds ${MAX_SHEEP} pictures. Delete some first.`
                        : 'Could not save. Try again.'
                ),
        }
    );

    const choose = (file?: File) => {
        if (!file) return;
        setProblem('');
        setPicture(undefined);
        choosing.mutate(file);
    };

    const onSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (!picture || saving.isLoading) return;
        setProblem('');
        saving.mutate(picture.blob);
    };

    return (
        <Dialog label={`Add a picture to ${fence}`} onClose={onClose}>
            <form className={style.form} onSubmit={onSubmit}>
                <h2>Add a picture to {fence}</h2>
                <label className={forms.field}>
                    Picture
                    <input
                        type='file'
                        accept='image/*'
                        disabled={choosing.isLoading || saving.isLoading}
                        onChange={event => choose(event.target.files?.[0])}
                    />
                </label>
                {choosing.isLoading && <p>Getting it ready…</p>}
                {picture && <img className={style.preview} src={picture.url} alt='What you chose' />}
                <label className={forms.field}>
                    Note (optional)
                    <input value={note} maxLength={200} onChange={event => setNote(event.target.value)} />
                </label>
                <label className={forms.field}>
                    Day
                    <input type='date' required value={day} onChange={event => setDay(event.target.value)} />
                </label>
                <p role='alert' className={style.problem}>{problem}</p>
                <div className={forms.row}>
                    <button className={forms.button} disabled={!picture || saving.isLoading}>
                        {saving.isLoading ? 'Saving…' : 'Add'}
                    </button>
                    <button type='button' className={`${forms.button} ${forms.plain}`} onClick={onClose}>
                        Cancel
                    </button>
                </div>
            </form>
        </Dialog>
    );
}
