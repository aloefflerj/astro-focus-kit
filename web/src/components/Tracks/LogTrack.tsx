import { planTrack, toDayKey, Track } from '@afk/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useState } from 'react';
import { useTracksApi } from '../../services/tracks/useTracksApi';
import forms from '../../common/css/forms.module.scss';
import style from './Tracks.module.scss';

/** Suggests what is left for today, but any amount can be typed. */
export function LogTrack({ track }: { track: Track }) {
    const queryClient = useQueryClient();
    const { logTrack } = useTracksApi();
    const { left, logged } = planTrack(track, toDayKey(new Date()));
    const [typed, setTyped] = useState<string | null>(null);

    const logging = useMutation(
        (amount: number) => logTrack(track.id, amount),
        {
            onSuccess: () => setTyped(null),
            onSettled: () => queryClient.invalidateQueries(['tracks']),
        }
    );

    const value = typed ?? (left > 0 ? String(left) : '');
    const amount = Number(value);
    const valid = Number.isInteger(amount) && amount > 0;

    const onSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (valid) logging.mutate(amount);
    };

    return (
        <form className={style.log} onSubmit={onSubmit}>
            {track.done < track.total && (
                <>
                    <label className={forms.field}>
                        <span className={style.hidden}>
                            {track.unit} done in {track.name}
                        </span>
                        <input
                            type='number'
                            inputMode='numeric'
                            min={1}
                            step={1}
                            value={value}
                            onChange={e => setTyped(e.target.value)}
                        />
                    </label>
                    <button
                        className={forms.button}
                        disabled={!valid || logging.isLoading}
                    >
                        Log
                    </button>
                </>
            )}
            {logged > 0 && (
                <button
                    type='button'
                    className={`${forms.button} ${forms.plain}`}
                    disabled={logging.isLoading}
                    onClick={() => logging.mutate(-logged)}
                >
                    Undo today
                </button>
            )}
        </form>
    );
}
