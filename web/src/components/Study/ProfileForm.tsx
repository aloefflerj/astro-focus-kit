import { StudyProfile } from '@afk/shared/study';
import { FormEvent, useState } from 'react';
import forms from '../../common/css/forms.module.scss';
import style from './Study.module.scss';

interface Props {
    profile: StudyProfile | null;
    saving: boolean;
    onSave: (profile: StudyProfile) => void;
    onCancel?: () => void;
}

export function ProfileForm({ profile, saving, onSave, onCancel }: Props) {
    const [role, setRole] = useState(profile?.role ?? '');
    const [expectations, setExpectations] = useState(profile?.expectations ?? '');
    const [gaps, setGaps] = useState(profile?.gaps ?? '');
    const [weekMinutes, setWeekMinutes] = useState(
        String(profile?.weekMinutes ?? 120)
    );
    const [language, setLanguage] = useState(profile?.language ?? '');

    const minutes = /^\d+$/.test(weekMinutes) ? Number(weekMinutes) : 0;
    const valid =
        role.trim() !== '' &&
        language.trim() !== '' &&
        minutes >= 10 &&
        minutes <= 3000;

    const onSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (!valid) return;
        onSave({
            role: role.trim(),
            expectations: expectations.trim(),
            gaps: gaps.trim(),
            weekMinutes: minutes,
            language: language.trim(),
        });
    };

    return (
        <form className={`${forms.panel} ${style.form}`} onSubmit={onSubmit}>
            <h2>Your profile</h2>
            <label className={forms.field}>
                What are you studying for?
                <input
                    value={role}
                    maxLength={200}
                    onChange={e => setRole(e.target.value)}
                />
            </label>
            <label className={forms.field}>
                What is expected of you?
                <textarea
                    value={expectations}
                    maxLength={3000}
                    onChange={e => setExpectations(e.target.value)}
                />
            </label>
            <label className={forms.field}>
                What feels weak?
                <textarea
                    value={gaps}
                    maxLength={3000}
                    onChange={e => setGaps(e.target.value)}
                />
            </label>
            <p>Only your own plans. Leave out private information about your work.</p>
            <div className={forms.row}>
                <label className={forms.field}>
                    Minutes per week
                    <input
                        inputMode='numeric'
                        value={weekMinutes}
                        maxLength={4}
                        onChange={e => setWeekMinutes(e.target.value)}
                    />
                </label>
                <label className={forms.field}>
                    Language of the lessons
                    <input
                        value={language}
                        maxLength={40}
                        onChange={e => setLanguage(e.target.value)}
                    />
                </label>
            </div>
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
