import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useState } from 'react';
import forms from '../../common/css/forms.module.scss';
import style from './AddForm.module.scss';

interface Props {
    label: string;
    button: string;
    maxLength: number;
    /** The query to load again after saving. */
    queryKey: string;
    initial?: string;
    onSave: (text: string) => Promise<unknown>;
    onSaved?: () => void;
}

/** One line of text and a button. It keeps the text when saving fails. */
export function AddForm({
    label,
    button,
    maxLength,
    queryKey,
    initial = '',
    onSave,
    onSaved,
}: Props) {
    const queryClient = useQueryClient();
    const [text, setText] = useState(initial);
    const saving = useMutation(onSave, {
        onSuccess: () => {
            setText('');
            onSaved?.();
        },
        onSettled: () => {
            void queryClient.invalidateQueries([queryKey]);
        },
    });

    const onSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (text.trim() !== '' && !saving.isLoading) saving.mutate(text.trim());
    };

    return (
        <form className={style.add} onSubmit={onSubmit}>
            <label className={forms.field}>
                {label}
                <input
                    value={text}
                    maxLength={maxLength}
                    onChange={e => setText(e.target.value)}
                />
            </label>
            <button
                className={forms.button}
                disabled={text.trim() === '' || saving.isLoading}
            >
                {button}
            </button>
        </form>
    );
}
