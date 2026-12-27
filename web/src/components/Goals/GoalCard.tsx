import { Goal, GoalInput, toDayKey } from '@afk/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useGoalsApi } from '../../services/goals/useGoalsApi';
import { GoalForm } from './GoalForm';
import { GoalLinks, progressLines } from './useGoalLinks';
import forms from '../../common/css/forms.module.scss';
import style from './Goals.module.scss';

export function GoalCard({ goal, links }: { goal: Goal; links: GoalLinks }) {
    const { id, name, next, done } = goal;
    const queryClient = useQueryClient();
    const { updateGoal, setGoalDone, deleteGoal } = useGoalsApi();
    const [editing, setEditing] = useState(false);
    const onSettled = () => queryClient.invalidateQueries(['goals']);

    const updating = useMutation((input: GoalInput) => updateGoal(id, input), {
        onSuccess: () => setEditing(false),
        onSettled,
    });
    const finishing = useMutation(() => setGoalDone(id, !done), { onSettled });
    const deleting = useMutation(() => deleteGoal(id), { onSettled });

    if (editing) {
        return (
            <GoalForm
                title='Edit goal'
                goal={goal}
                links={links}
                saving={updating.isLoading}
                onSave={updating.mutate}
                onCancel={() => setEditing(false)}
            />
        );
    }

    return (
        <section className={`${forms.panel} ${style.card}`}>
            <h3 className={done ? style.done : ''}>{name}</h3>
            {next && !done && <p>Next: {next}</p>}
            <ul>
                {progressLines(goal, links, toDayKey(new Date())).map(
                    ({ text, percent }, index) => (
                        <li key={index}>
                            {text}
                            {percent !== undefined && (
                                <progress
                                    className={forms.bar}
                                    value={percent}
                                    max={100}
                                    aria-label={text}
                                />
                            )}
                        </li>
                    )
                )}
            </ul>
            <div className={`${forms.row} ${style.manage}`}>
                <button
                    className={forms.button}
                    aria-label={`${done ? 'Reopen' : 'Mark as done'}: ${name}`}
                    disabled={finishing.isLoading}
                    onClick={() => finishing.mutate()}
                >
                    {done ? 'Reopen' : 'Mark as done'}
                </button>
                <button
                    className={`${forms.button} ${forms.plain}`}
                    aria-label={`Edit ${name}`}
                    onClick={() => setEditing(true)}
                >
                    Edit
                </button>
                <button
                    className={`${forms.button} ${forms.plain}`}
                    aria-label={`Delete ${name}`}
                    disabled={deleting.isLoading}
                    onClick={() =>
                        confirm(`Delete "${name}"?`) && deleting.mutate()
                    }
                >
                    Delete
                </button>
            </div>
        </section>
    );
}
