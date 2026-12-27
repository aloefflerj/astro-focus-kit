import { Routine, RoutineInput, toDayKey } from '@afk/shared';
import { FormEvent, useState } from 'react';
import { WeekdayPicker } from '../WeekdayPicker/WeekdayPicker';
import forms from '../../common/css/forms.module.scss';
import style from './Routines.module.scss';

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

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
    const [days, setDays] = useState(routine?.days ?? EVERY_DAY);
    const [isMonthly, setIsMonthly] = useState(!!routine?.monthly);
    const [monthDay, setMonthDay] = useState(String(routine?.monthly?.day ?? 1));

    const day = Number(monthDay);
    const validDays = isMonthly
        ? Number.isInteger(day) && day >= 1 && day <= 31
        : days.length > 0;
    const input: RoutineInput = {
        name: name.trim(),
        time,
        days: isMonthly ? EVERY_DAY : days,
        monthly: isMonthly
            ? { day, from: routine?.monthly?.from ?? toDayKey(new Date()) }
            : null,
    };
    const valid = input.name !== '' && validDays;

    const hint = () => {
        if (!validDays)
            return isMonthly
                ? 'Choose a day from 1 to 31.'
                : 'Choose at least one weekday.';
        return isMonthly
            ? 'It stays on Today from that day until you tick it, and never blocks your sites.'
            : 'Routines never block your sites.';
    };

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
                <label className={forms.field}>
                    Comes back
                    <select
                        value={isMonthly ? 'monthly' : 'weekly'}
                        onChange={e => setIsMonthly(e.target.value === 'monthly')}
                    >
                        <option value='weekly'>On weekdays I choose</option>
                        <option value='monthly'>Every month</option>
                    </select>
                </label>
                {isMonthly && (
                    <label className={`${forms.field} ${style.monthDay}`}>
                        From day
                        <input
                            type='number'
                            inputMode='numeric'
                            min={1}
                            max={31}
                            value={monthDay}
                            onChange={e => setMonthDay(e.target.value)}
                        />
                    </label>
                )}
            </div>
            {!isMonthly && (
                <WeekdayPicker legend='Do it on' days={days} onChange={setDays} />
            )}
            <p aria-live='polite'>{hint()}</p>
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
