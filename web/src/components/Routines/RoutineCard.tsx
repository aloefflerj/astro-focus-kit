import { Routine, RoutineInput } from '@afk/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { weekdaysText } from '../../common/utils/weekdays';
import { useRoutinesApi } from '../../services/routines/useRoutinesApi';
import { RoutineForm } from './RoutineForm';
import { Streak } from './Streak';
import forms from '../../common/css/forms.module.scss';
import style from './Routines.module.scss';

export function RoutineCard({ routine }: { routine: Routine }) {
    const { id, name, time, days } = routine;
    const queryClient = useQueryClient();
    const { updateRoutine, deleteRoutine } = useRoutinesApi();
    const [editing, setEditing] = useState(false);
    const onSettled = () => queryClient.invalidateQueries(['routines']);

    const updating = useMutation(
        (input: RoutineInput) => updateRoutine(id, input),
        { onSuccess: () => setEditing(false), onSettled }
    );
    const deleting = useMutation(() => deleteRoutine(id), { onSettled });

    if (editing) {
        return (
            <RoutineForm
                title='Edit routine'
                routine={routine}
                saving={updating.isLoading}
                onSave={updating.mutate}
                onCancel={() => setEditing(false)}
            />
        );
    }

    return (
        <section className={`${forms.panel} ${style.card}`}>
            <h2>{name}</h2>
            <p>{weekdaysText(days) + (time && ` at ${time}`)}</p>
            <Streak routine={routine} />
            <div className={`${forms.row} ${style.manage}`}>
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
                        confirm(`Delete "${name}" and its history?`) &&
                        deleting.mutate()
                    }
                >
                    Delete
                </button>
            </div>
        </section>
    );
}
