import { countStudyDays, toDayKey, Track, TrackInput } from '@afk/shared';
import { FormEvent, useState } from 'react';
import { WeekdayPicker } from '../WeekdayPicker/WeekdayPicker';
import { paceText } from './planText';
import forms from '../../common/css/forms.module.scss';
import style from './Tracks.module.scss';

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

    const [isWeekly, setIsWeekly] = useState(!!track?.weekTarget);
    const [weekTarget, setWeekTarget] = useState(
        String(track?.weekTarget ?? '')
    );

    const input: TrackInput = {
        name: name.trim(),
        unit: unit.trim(),
        total: total === '' ? NaN : Number(total),
        done: done === '' ? NaN : Number(done),
        dueDay,
        studyDays,
        weekTarget: isWeekly ? Number(weekTarget) : null,
    };
    const amountsOk =
        inRange(input.total, 1, 100_000) && inRange(input.done, 0, input.total);
    const valid =
        input.name !== '' &&
        input.unit !== '' &&
        amountsOk &&
        /^\d{4}-\d{2}-\d{2}$/.test(dueDay) &&
        (input.weekTarget === null
            ? studyDays.length > 0
            : inRange(input.weekTarget, 1, 100_000));

    const days = valid ? countStudyDays(today, dueDay, studyDays) : 0;
    const share = Math.ceil((input.total - input.done) / Math.max(1, days));

    const hint = () => {
        if (total !== '' && done !== '' && !amountsOk)
            return 'Use whole numbers, with no more done than the total.';
        if (!isWeekly && studyDays.length === 0) return 'Choose at least one weekday.';
        if (!valid)
            return isWeekly
                ? 'Fill everything in to see when it ends.'
                : 'Fill everything in to see your daily share.';
        if (isWeekly) {
            const { logDay = null, logAmount = 0, weekAmount = 0 } = track ?? {};
            const planned = { ...input, logDay, logAmount, weekAmount };
            return paceText(planned, today) || 'Finished.';
        }
        if (days === 0) return 'There is no study day left before that date.';
        return `${input.unit} per study day: about ${share}. Study days left: ${days}.`;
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
                <label className={forms.field}>
                    Plan it
                    <select
                        value={isWeekly ? 'week' : 'day'}
                        onChange={e => setIsWeekly(e.target.value === 'week')}
                    >
                        <option value='day'>Per day</option>
                        <option value='week'>Per week</option>
                    </select>
                </label>
                {isWeekly && (
                    <label className={`${forms.field} ${style.number}`}>
                        Each week
                        <input
                            type='number'
                            inputMode='numeric'
                            min={1}
                            value={weekTarget}
                            onChange={e => setWeekTarget(e.target.value)}
                        />
                    </label>
                )}
            </div>
            {!isWeekly && (
                <WeekdayPicker
                    legend='Study on'
                    days={studyDays}
                    onChange={setStudyDays}
                />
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
