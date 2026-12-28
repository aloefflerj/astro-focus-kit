import { isRoutineDay } from '@afk/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useRoutinesApi } from '../../services/routines/useRoutinesApi';
import { Streak } from './Streak';
import forms from '../../common/css/forms.module.scss';
import style from './Routines.module.scss';

interface Props {
    /** The day being filled in: today, or yesterday. */
    day: string;
    isToday: boolean;
}

export function DayRoutines({ day, isToday }: Props) {
    const queryClient = useQueryClient();
    const { getRoutines, setRoutineDone } = useRoutinesApi();
    const { data: routines, isError } = useQuery(['routines'], getRoutines);
    const ticking = useMutation(
        ({ id, done }: { id: string; done: boolean }) =>
            setRoutineDone(id, day, done),
        { onSettled: () => queryClient.invalidateQueries(['routines']) }
    );
    const planned = routines?.filter(
        routine =>
            isRoutineDay(routine, day) &&
            // Once a month is enough, also when it was done after that day
            !(routine.monthly && routine.doneDays.some(done => done > day))
    );

    return (
        <section className={`${forms.panel} ${style.todayPanel}`}>
            <h2>Routines</h2>
            {isError && (
                <p>Could not load your routines. Refresh the page to try again.</p>
            )}
            {planned?.length === 0 && (
                <p>No routines for {isToday ? 'today' : 'yesterday'}.</p>
            )}
            <ul>
                {planned?.map(routine => {
                    const done = routine.doneDays.includes(day);
                    return (
                        <li key={routine.id}>
                            <label className={forms.check}>
                                <input
                                    type='checkbox'
                                    checked={done}
                                    disabled={ticking.isLoading}
                                    onChange={() =>
                                        ticking.mutate({
                                            id: routine.id,
                                            done: !done,
                                        })
                                    }
                                />
                                {routine.time && <span>{routine.time}</span>}
                                <span
                                    className={`${style.name} ${
                                        done ? style.done : ''
                                    }`}
                                >
                                    {routine.name}
                                </span>
                                <Streak routine={routine} />
                            </label>
                        </li>
                    );
                })}
            </ul>
            {routines && (
                <Link to='/routines'>
                    {routines.length === 0
                        ? 'Add your first routine'
                        : 'See all routines'}
                </Link>
            )}
        </section>
    );
}
