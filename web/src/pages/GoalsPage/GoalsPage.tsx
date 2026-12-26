import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { GoalCard } from '../../components/Goals/GoalCard';
import { GoalForm } from '../../components/Goals/GoalForm';
import { useGoalLinks } from '../../components/Goals/useGoalLinks';
import { useGoalsApi } from '../../services/goals/useGoalsApi';
import { DashboardLayoutPage } from '../DashboardLayoutPage';
import forms from '../../common/css/forms.module.scss';
import style from '../../components/Goals/Goals.module.scss';

export function GoalsPage() {
    const queryClient = useQueryClient();
    const { getGoals, createGoal } = useGoalsApi();
    const { data: goals = [], isLoading, isError } = useQuery(
        ['goals'],
        getGoals
    );
    const { links, ...linked } = useGoalLinks();
    // A new key gives an empty form after each goal that is saved
    const [formKey, setFormKey] = useState(0);
    const creating = useMutation(createGoal, {
        onSuccess: () => setFormKey(key => key + 1),
        onSettled: () => queryClient.invalidateQueries(['goals']),
    });
    const years = [...new Set(goals.map(({ year }) => year))];

    return (
        <DashboardLayoutPage loading={isLoading || linked.isLoading}>
            <div className={forms.page}>
                <header>
                    <h1>Goals</h1>
                    <p>What you want from the year, and what moves it forward.</p>
                </header>
                {(isError || linked.isError) && (
                    <p>
                        Could not load everything. Refresh the page to try again.
                    </p>
                )}
                <>
                    {years.map(year => (
                        <section key={year} className={style.yearGroup}>
                            <h2>{year}</h2>
                            <div className={style.grid}>
                                {goals
                                    .filter(goal => goal.year === year)
                                    .map(goal => (
                                        <GoalCard
                                            key={goal.id}
                                            goal={goal}
                                            links={links}
                                        />
                                    ))}
                            </div>
                        </section>
                    ))}
                </>
                <GoalForm
                    key={formKey}
                    title='Add a goal'
                    links={links}
                    saving={creating.isLoading}
                    onSave={creating.mutate}
                />
            </div>
        </DashboardLayoutPage>
    );
}
