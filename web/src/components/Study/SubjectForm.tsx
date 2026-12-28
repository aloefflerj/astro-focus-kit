import { Subject, SubjectInput } from '@afk/shared/study';
import { FormEvent, useState } from 'react';
import forms from '../../common/css/forms.module.scss';
import style from './Study.module.scss';

interface Props {
    subject?: Subject;
    saving: boolean;
    onSave: (input: SubjectInput) => void;
    onCancel?: () => void;
}

export function SubjectForm({ subject, saving, onSave, onCancel }: Props) {
    const [name, setName] = useState(subject?.name ?? '');
    const [why, setWhy] = useState(subject?.why ?? '');
    const valid = name.trim() !== '';

    const onSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (valid) onSave({ name: name.trim(), why: why.trim() });
    };

    return (
        <form className={`${forms.panel} ${style.form}`} onSubmit={onSubmit}>
            <h2>{subject ? 'Edit subject' : 'Add a subject'}</h2>
            <label className={forms.field}>
                {subject ? 'Name' : 'Subject'}
                <input
                    value={name}
                    maxLength={100}
                    onChange={e => setName(e.target.value)}
                />
            </label>
            <label className={forms.field}>
                {subject ? 'Why' : 'Why it helps (optional)'}
                <input
                    value={why}
                    maxLength={500}
                    onChange={e => setWhy(e.target.value)}
                />
            </label>
            <div className={forms.row}>
                <button className={forms.button} disabled={!valid || saving}>
                    {subject ? 'Save' : 'Add'}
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
