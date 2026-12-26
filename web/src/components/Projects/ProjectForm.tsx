import { Project, ProjectInput } from '@afk/shared';
import { FormEvent, useState } from 'react';
import forms from '../../common/css/forms.module.scss';
import style from './Projects.module.scss';

interface Props {
    title: string;
    project?: Project;
    saving: boolean;
    onSave: (input: ProjectInput) => void;
    onCancel?: () => void;
}

const isLink = (value: string) => value === '' || /^https:\/\/\S+$/.test(value);

export function ProjectForm({ title, project, saving, onSave, onCancel }: Props) {
    const [name, setName] = useState(project?.name ?? '');
    const [next, setNext] = useState(project?.next ?? '');
    const [last, setLast] = useState(project?.last ?? '');
    const [repoUrl, setRepoUrl] = useState(project?.repoUrl ?? '');
    const [notionUrl, setNotionUrl] = useState(project?.notionUrl ?? '');

    const input: ProjectInput = {
        name: name.trim(),
        next: next.trim(),
        last: last.trim(),
        repoUrl: repoUrl.trim(),
        notionUrl: notionUrl.trim(),
    };
    const linksOk = isLink(input.repoUrl) && isLink(input.notionUrl);
    const valid = input.name !== '' && linksOk;

    const onSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (valid) onSave(input);
    };

    return (
        <form className={`${forms.panel} ${style.card}`} onSubmit={onSubmit}>
            <h2>{title}</h2>
            <label className={forms.field}>
                Name
                <input
                    value={name}
                    maxLength={60}
                    onChange={e => setName(e.target.value)}
                />
            </label>
            <label className={forms.field}>
                Next step
                <input
                    value={next}
                    maxLength={130}
                    placeholder='What to do when you come back'
                    onChange={e => setNext(e.target.value)}
                />
            </label>
            <label className={forms.field}>
                Last thing done
                <input
                    value={last}
                    maxLength={130}
                    onChange={e => setLast(e.target.value)}
                />
            </label>
            <label className={forms.field}>
                Repo link
                <input
                    inputMode='url'
                    value={repoUrl}
                    maxLength={500}
                    placeholder='https://'
                    onChange={e => setRepoUrl(e.target.value)}
                />
            </label>
            <label className={forms.field}>
                Notion link
                <input
                    inputMode='url'
                    value={notionUrl}
                    maxLength={500}
                    placeholder='https://'
                    onChange={e => setNotionUrl(e.target.value)}
                />
            </label>
            <p aria-live='polite'>
                {linksOk
                    ? 'Only the name is required.'
                    : 'Links must start with https://'}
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
