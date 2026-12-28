import { loggedAfter, planTrack, toDayKey, Track } from '@afk/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useState } from 'react';
import { useTracksApi } from '../../services/tracks/useTracksApi';
import forms from '../../common/css/forms.module.scss';
import style from './Tracks.module.scss';

interface Props {
    track: Track;
    /** Today when it is missing. */
    day?: string;
}

/** Suggests what is left for the day, or 1 in a weekly track. Any amount can be typed. */
export function LogTrack({ track, day }: Props) {
    const queryClient = useQueryClient();
    const { logTrack } = useTracksApi();
    const { left, logged, week } = planTrack(
        track,
        day ?? toDayKey(new Date())
    );
    const [typed, setTyped] = useState<string | null>(null);

    const logging = useMutation(
        (amount: number) => logTrack(track.id, amount, day ?? toDayKey(new Date())),
        {
            onSuccess: () => setTyped(null),
            onSettled: () => queryClient.invalidateQueries(['tracks']),
        }
    );

    const suggested = week === null ? left : Math.min(1, left);
    const unknown = day !== undefined && loggedAfter(track, day);
    const value =
        typed ?? (suggested > 0 && !unknown ? String(suggested) : '');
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
                    {day && day < toDayKey(new Date())
                        ? 'Undo yesterday'
                        : 'Undo today'}
                </button>
            )}
        </form>
    );
}
