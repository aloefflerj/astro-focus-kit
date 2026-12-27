import { planTrack, toDayKey, Track, TrackInput } from '@afk/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import moment from 'moment';
import { useState } from 'react';
import { progressText } from '../../common/utils/progress';
import { useTracksApi } from '../../services/tracks/useTracksApi';
import { LogTrack } from './LogTrack';
import { paceText, planText } from './planText';
import { TrackForm } from './TrackForm';
import forms from '../../common/css/forms.module.scss';
import style from './Tracks.module.scss';

export function TrackCard({ track }: { track: Track }) {
    const queryClient = useQueryClient();
    const { updateTrack, deleteTrack } = useTracksApi();
    const [editing, setEditing] = useState(false);
    const onSettled = () => queryClient.invalidateQueries(['tracks']);

    const updating = useMutation(
        (input: TrackInput) => updateTrack(track.id, input),
        { onSuccess: () => setEditing(false), onSettled }
    );
    const deleting = useMutation(() => deleteTrack(track.id), { onSettled });

    if (editing) {
        return (
            <TrackForm
                title='Edit track'
                track={track}
                saving={updating.isLoading}
                onSave={updating.mutate}
                onCancel={() => setEditing(false)}
            />
        );
    }

    const today = toDayKey(new Date());
    const plan = planTrack(track, today);
    const pace = paceText(track, today);
    const { name, unit, done, total, dueDay } = track;

    return (
        <section className={`${forms.panel} ${style.card}`}>
            <h2>{name}</h2>
            <progress className={forms.bar} value={done} max={total} aria-label={`${name} progress`} />
            <p>
                {progressText(done, total, unit)}, due {moment(dueDay).format('D MMM YYYY')}
            </p>
            <p className={style.today}>{planText(track, plan)}</p>
            {pace && <p>{pace}</p>}
            <LogTrack track={track} />
            <div className={forms.row}>
                <button
                    className={`${forms.button} ${forms.plain}`}
                    aria-label={`Edit ${name}`}
                    onClick={() => setEditing(true)}
                >
                    Edit
                </button>
                <button
                    className={`${forms.button} ${forms.plain}`}
                    aria-label={`Delete ${name}`}
                    disabled={deleting.isLoading}
                    onClick={() =>
                        confirm(`Delete "${name}" and its progress?`) &&
                        deleting.mutate()
                    }
                >
                    Delete
                </button>
            </div>
        </section>
    );
}
