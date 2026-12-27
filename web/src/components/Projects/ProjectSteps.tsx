import { Project, toDayKey } from '@afk/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useState } from 'react';
import { useProjectsApi } from '../../services/projects/useProjectsApi';
import { useTasksApi } from '../../services/tasks/useTasksApi';
import forms from '../../common/css/forms.module.scss';
import { OpenOnComputer } from './OpenOnComputer';
import style from './Projects.module.scss';

/** Where the project stopped, and what to do about it. */
export function ProjectSteps({ project }: { project: Project }) {
    const { id, name, next, last, repoUrl, notionUrl } = project;
    const queryClient = useQueryClient();
    const { finishStep } = useProjectsApi();
    const { getTasksBetween, createTask } = useTasksApi();
    // The step being finished, kept in case the project changes meanwhile
    const [finished, setFinished] = useState<string | null>(null);
    const [typed, setTyped] = useState('');

    const today = toDayKey(new Date());
    const { data: tasks } = useQuery(['tasks', 'day', today], () =>
        getTasksBetween(today, today)
    );
    const title = `${name}: ${next}`;
    const added = !!tasks?.some(task => task.title === title);

    // Both wait for the new data, so the buttons can't be pressed on old data
    const finishing = useMutation(
        (step: { finished: string; next: string }) => finishStep(id, step),
        {
            onSuccess: () => {
                setFinished(null);
                setTyped('');
            },
            onSettled: () => queryClient.invalidateQueries(['projects']),
        }
    );
    const adding = useMutation(createTask, {
        onSettled: () => queryClient.invalidateQueries(['tasks']),
    });

    const onAdd = () =>
        tasks &&
        adding.mutate({
            title,
            description: '',
            day: today,
            order: Math.max(-1, ...tasks.map(({ order }) => order)) + 1,
        });

    const nextStep = typed.trim();
    const canSave = nextStep !== '' || !!finished;
    const onSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (finished === null || !canSave) return;
        finishing.mutate({ finished, next: nextStep });
    };

    const doneText = next ? 'Step done' : 'Set next step';
    const addText = added ? 'Added to today' : 'Add to today';

    return (
        <>
            <dl className={style.steps}>
                <dt>Next</dt>
                <dd>{next || 'Not decided yet'}</dd>
                {last && (
                    <>
                        <dt>Last time</dt>
                        <dd>{last}</dd>
                    </>
                )}
            </dl>
            {finished === null ? (
                <div className={forms.row}>
                    <button
                        className={forms.button}
                        aria-label={`${doneText}: ${name}`}
                        disabled={finishing.isLoading}
                        onClick={() => setFinished(next)}
                    >
                        {doneText}
                    </button>
                    {next && (
                        <button
                            className={`${forms.button} ${forms.plain}`}
                            aria-label={`${addText}: ${name}`}
                            disabled={
                                !tasks ||
                                added ||
                                adding.isLoading ||
                                finishing.isLoading
                            }
                            onClick={onAdd}
                        >
                            {addText}
                        </button>
                    )}
                </div>
            ) : (
                <form className={style.ask} onSubmit={onSubmit}>
                    <label className={forms.field}>
                        What&apos;s next?
                        <input
                            autoFocus
                            value={typed}
                            maxLength={130}
                            onChange={e => setTyped(e.target.value)}
                        />
                    </label>
                    <div className={forms.row}>
                        <button
                            className={forms.button}
                            disabled={!canSave || finishing.isLoading}
                        >
                            Save next step
                        </button>
                        <button
                            type='button'
                            className={`${forms.button} ${forms.plain}`}
                            onClick={() => setFinished(null)}
                        >
                            Cancel
                        </button>
                    </div>
                </form>
            )}
            <OpenOnComputer project={project} />
            {(repoUrl || notionUrl) && (
                <p className={style.links}>
                    {repoUrl && (
                        <a href={repoUrl} target='_blank' rel='noreferrer'>
                            Repo
                        </a>
                    )}
                    {notionUrl && (
                        <a href={notionUrl} target='_blank' rel='noreferrer'>
                            Notion
                        </a>
                    )}
                </p>
            )}
        </>
    );
}
