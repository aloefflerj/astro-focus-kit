import { Routine, RoutineInput } from '@afk/shared';
import { FormEvent, useState } from 'react';
import { WeekdayPicker } from '../WeekdayPicker/WeekdayPicker';
import forms from '../../common/css/forms.module.scss';
import style from './Routines.module.scss';

interface Props {
    title: string;
    routine?: Routine;
    saving: boolean;
    onSave: (input: RoutineInput) => void;
    onCancel?: () => void;
}

export function RoutineForm({ title, routine, saving, onSave, onCancel }: Props) {
    const [name, setName] = useState(routine?.name ?? '');
    const [time, setTime] = useState(routine?.time ?? '');
    const [days, setDays] = useState(routine?.days ?? [0, 1, 2, 3, 4, 5, 6]);

    const input: RoutineInput = { name: name.trim(), time, days };
    const valid = input.name !== '' && days.length > 0;

    const onSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (valid) onSave(input);
    };

    return (
        <form className={forms.panel} onSubmit={onSubmit}>
            <h2>{title}</h2>
            <div className={forms.row}>
                <label className={`${forms.field} ${style.wide}`}>
                    Name
                    <input
                        value={name}
                        maxLength={100}
                        onChange={e => setName(e.target.value)}
                    />
                </label>
                <label className={forms.field}>
                    Time (optional)
                    <input
                        type='time'
                        value={time}
                        onChange={e => setTime(e.target.value)}
                    />
                </label>
            </div>
            <WeekdayPicker legend='Do it on' days={days} onChange={setDays} />
            <p aria-live='polite'>
                {days.length === 0
                    ? 'Choose at least one weekday.'
                    : 'Routines never block your sites.'}
            </p>
            <div className={forms.row}>
                <button className={forms.button} disabled={!valid || saving}>
                    Save
                </button>
                {onCancel && (
                    <button
                        type='button'
                        className={`${forms.button} ${forms.plain}`}
                        onClick={onCancel}
                    >
                        Cancel
                    </button>
                )}
            </div>
        </form>
    );
}
