import { countStudyDays, toDayKey, Track, TrackInput } from '@afk/shared';
import { FormEvent, useState } from 'react';
import forms from '../../common/css/forms.module.scss';
import style from './Tracks.module.scss';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface Props {
    title: string;
    track?: Track;
    saving: boolean;
    onSave: (input: TrackInput) => void;
    onCancel?: () => void;
}

const inRange = (value: number, min: number, max: number) =>
    Number.isInteger(value) && value >= min && value <= max;

export function TrackForm({ title, track, saving, onSave, onCancel }: Props) {
    const today = toDayKey(new Date());
    const [name, setName] = useState(track?.name ?? '');
    const [unit, setUnit] = useState(track?.unit ?? 'pages');
    const [total, setTotal] = useState(String(track?.total ?? ''));
    const [done, setDone] = useState(String(track?.done ?? 0));
    const [dueDay, setDueDay] = useState(track?.dueDay ?? '');
    const [studyDays, setStudyDays] = useState(
        track?.studyDays ?? [0, 1, 2, 3, 4, 5, 6]
    );

    const input: TrackInput = {
        name: name.trim(),
        unit: unit.trim(),
        total: total === '' ? NaN : Number(total),
        done: done === '' ? NaN : Number(done),
        dueDay,
        studyDays,
    };
    const amountsOk =
        inRange(input.total, 1, 100_000) && inRange(input.done, 0, input.total);
    const valid =
        input.name !== '' &&
        input.unit !== '' &&
        amountsOk &&
        /^\d{4}-\d{2}-\d{2}$/.test(dueDay) &&
        studyDays.length > 0;

    const days = valid ? countStudyDays(today, dueDay, studyDays) : 0;
    const share = Math.ceil((input.total - input.done) / Math.max(1, days));

    const hint = () => {
        if (total !== '' && done !== '' && !amountsOk)
            return 'Use whole numbers, with no more done than the total.';
        if (studyDays.length === 0) return 'Choose at least one weekday.';
        if (!valid) return 'Fill everything in to see your daily share.';
        if (days === 0) return 'There is no study day left before that date.';
        return `${input.unit} per study day: about ${share}. Study days left: ${days}.`;
    };

    const toggleDay = (day: number) =>
        setStudyDays(current =>
            current.includes(day)
                ? current.filter(other => other !== day)
                : [...current, day].sort()
        );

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
                        maxLength={200}
                        placeholder='A book, a subject, a course...'
                        onChange={e => setName(e.target.value)}
                    />
                </label>
                <label className={forms.field}>
                    Counted in
                    <input
                        value={unit}
                        maxLength={40}
                        placeholder='pages, topics, lessons'
                        onChange={e => setUnit(e.target.value)}
                    />
                </label>
                <label className={`${forms.field} ${style.number}`}>
                    Total
                    <input
                        type='number'
                        min={1}
                        value={total}
                        onChange={e => setTotal(e.target.value)}
                    />
                </label>
                <label className={`${forms.field} ${style.number}`}>
                    Already done
                    <input
                        type='number'
                        min={0}
                        value={done}
                        onChange={e => setDone(e.target.value)}
                    />
                </label>
                <label className={forms.field}>
                    Finish by
                    <input
                        type='date'
                        value={dueDay}
                        onChange={e => setDueDay(e.target.value)}
                    />
                </label>
            </div>
            <fieldset className={style.weekdays}>
                <legend>Study on</legend>
                {WEEKDAYS.map((label, day) => (
                    <label key={label} className={forms.check}>
                        <input
                            type='checkbox'
                            checked={studyDays.includes(day)}
                            onChange={() => toggleDay(day)}
                        />
                        {label}
                    </label>
                ))}
            </fieldset>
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
