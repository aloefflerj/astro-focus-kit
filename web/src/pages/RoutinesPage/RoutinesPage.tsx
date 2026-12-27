import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { RoutineCard } from '../../components/Routines/RoutineCard';
import { RoutineForm } from '../../components/Routines/RoutineForm';
import { useRoutinesApi } from '../../services/routines/useRoutinesApi';
import { DashboardLayoutPage } from '../DashboardLayoutPage';
import forms from '../../common/css/forms.module.scss';
import style from '../../components/Routines/Routines.module.scss';

export function RoutinesPage() {
    const queryClient = useQueryClient();
    const { getRoutines, createRoutine } = useRoutinesApi();
    // A new key gives an empty form after each routine that is saved
    const [formKey, setFormKey] = useState(0);

    const { data: routines = [], isLoading, isError } = useQuery(
        ['routines'],
        getRoutines
    );
    const creating = useMutation(createRoutine, {
        onSuccess: () => setFormKey(key => key + 1),
        onSettled: () => queryClient.invalidateQueries(['routines']),
    });

    return (
        <DashboardLayoutPage loading={isLoading}>
            <div className={forms.page}>
                <header>
                    <h1>Routines</h1>
                    <p>Habits that come back by themselves on the days you choose, or every month.</p>
                </header>
                {isError && (
                    <p>
                        Could not load your routines. Refresh the page to try
                        again.
                    </p>
                )}
                <div className={style.grid}>
                    {routines.map(routine => (
                        <RoutineCard key={routine.id} routine={routine} />
                    ))}
                </div>
                <RoutineForm
                    key={formKey}
                    title='Add a routine'
                    saving={creating.isLoading}
                    onSave={creating.mutate}
                />
            </div>
        </DashboardLayoutPage>
    );
}
