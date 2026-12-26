import { Goal, GoalInput } from '@afk/shared';
import { FormEvent, useState } from 'react';
import { GoalLinks } from './useGoalLinks';
import forms from '../../common/css/forms.module.scss';
import style from './Goals.module.scss';

interface LinkPickerProps {
    legend: string;
    options: { id: string; name: string }[];
    ids: string[];
    onChange: (ids: string[]) => void;
}

function LinkPicker({ legend, options, ids, onChange }: LinkPickerProps) {
    if (options.length === 0) return null;
    return (
        <fieldset className={style.picker}>
            <legend>{legend}</legend>
            {options.map(({ id, name }) => (
                <label key={id} className={forms.check}>
                    <input
                        type='checkbox'
                        checked={ids.includes(id)}
                        onChange={() =>
                            onChange(
                                ids.includes(id)
                                    ? ids.filter(other => other !== id)
                                    : [...ids, id]
                            )
                        }
                    />
                    {name}
                </label>
            ))}
        </fieldset>
    );
}

interface Props {
    title: string;
    goal?: Goal;
    links: GoalLinks;
    saving: boolean;
    onSave: (input: GoalInput) => void;
    onCancel?: () => void;
}

/** In December a new goal is for the next year. */
const defaultYear = () => {
    const now = new Date();
    return now.getFullYear() + (now.getMonth() === 11 ? 1 : 0);
};

export function GoalForm({ title, goal, links, saving, onSave, onCancel }: Props) {
    const [name, setName] = useState(goal?.name ?? '');
    const [year, setYear] = useState(String(goal?.year ?? defaultYear()));
    const [next, setNext] = useState(goal?.next ?? '');
    const [projectIds, setProjectIds] = useState(goal?.projectIds ?? []);
    const [trackIds, setTrackIds] = useState(goal?.trackIds ?? []);
    const [routineIds, setRoutineIds] = useState(goal?.routineIds ?? []);

    const valid = name.trim() !== '' && /^20\d\d$/.test(year);

    const onSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (!valid) return;
        onSave({
            name: name.trim(),
            year: Number(year),
            next: next.trim(),
            projectIds,
            trackIds,
            routineIds,
        });
    };

    return (
        <form className={forms.panel} onSubmit={onSubmit}>
            <h2>{title}</h2>
            <div className={forms.row}>
                <label className={`${forms.field} ${style.wide}`}>
                    Goal
                    <input
                        value={name}
                        maxLength={100}
                        onChange={e => setName(e.target.value)}
                    />
                </label>
                <label className={`${forms.field} ${style.year}`}>
                    Year
                    <input
                        inputMode='numeric'
                        value={year}
                        maxLength={4}
                        onChange={e => setYear(e.target.value)}
                    />
                </label>
                <label className={`${forms.field} ${style.wide}`}>
                    Next step (optional)
                    <input
                        value={next}
                        maxLength={130}
                        onChange={e => setNext(e.target.value)}
                    />
                </label>
            </div>
            <LinkPicker
                legend='Projects that move it forward'
                options={links.projects}
                ids={projectIds}
                onChange={setProjectIds}
            />
            <LinkPicker
                legend='Tracks that move it forward'
                options={links.tracks}
                ids={trackIds}
                onChange={setTrackIds}
            />
            <LinkPicker
                legend='Routines that move it forward'
                options={links.routines}
                ids={routineIds}
                onChange={setRoutineIds}
            />
            <div className={`${forms.row} ${style.buttons}`}>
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
