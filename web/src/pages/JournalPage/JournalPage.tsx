import { toDayKey } from '@afk/shared';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { World } from '../../components/Journal/World';
import { YourWeek } from '../../components/Journal/YourWeek';
import { useAppointmentsApi } from '../../services/calendar/useAppointmentsApi';
import {
    addWeeks,
    journalWeek,
    weekEnd,
    weekFrom,
    weekTitle,
} from '../../services/journal/week';
import { useReasonsApi } from '../../services/reasons/useReasonsApi';
import { useRoutinesApi } from '../../services/routines/useRoutinesApi';
import { useStudyApi } from '../../services/study/useStudyApi';
import { useTasksApi } from '../../services/tasks/useTasksApi';
import { useTeamApi } from '../../services/team/useTeamApi';
import { DashboardLayoutPage } from '../DashboardLayoutPage';
import forms from '../../common/css/forms.module.scss';
import style from '../../components/Journal/Journal.module.scss';

/** What happened in a week, with its reporter. */
function Week({ start, today }: { start: string; today: string }) {
    const { getTasksBetween } = useTasksApi();
    const { getReasons } = useReasonsApi();
    const { getRoutines } = useRoutinesApi();
    const { getAppointments } = useAppointmentsApi();
    const { getLessons } = useStudyApi();
    const { getTeam } = useTeamApi();

    const from = addWeeks(start, -1);
    const to = weekEnd(start);
    // Read once for all the weeks, except the tasks
    const options = { refetchOnWindowFocus: false, staleTime: 5 * 60_000 };
    const tasks = useQuery(
        ['tasks', 'between', from, to],
        () => getTasksBetween(from, to),
        options
    );
    const reasons = useQuery(['reasons'], getReasons, options);
    const routines = useQuery(['routines'], getRoutines, options);
    const appointments = useQuery(['appointments'], getAppointments, options);
    const lessons = useQuery(['study', 'lessons'], getLessons, options);
    const team = useQuery(['team'], getTeam, options);

    const all = [tasks, reasons, routines, appointments, lessons];
    if (
        tasks.data &&
        reasons.data &&
        routines.data &&
        appointments.data &&
        lessons.data
    ) {
        const data = {
            tasks: tasks.data,
            reasons: reasons.data,
            routines: routines.data,
            appointments: appointments.data,
            lessons: lessons.data,
        };
        return (
            <YourWeek
                week={journalWeek(data, start, today)}
                reporter={team.data?.partner}
            />
        );
    }
    return all.some(({ isError }) => isError) ? (
        <p>Could not load your week. Refresh the page to try again.</p>
    ) : (
        <p>Printing your week…</p>
    );
}

export function JournalPage() {
    const [params] = useSearchParams();
    const today = toDayKey(new Date());
    const start = weekFrom(params.get('week'), today);
    const isNow = start === weekFrom(null, today);
    const weekOf = (weeks: number) => `/journal?week=${addWeeks(start, weeks)}`;

    return (
        <DashboardLayoutPage>
            <div className={`${forms.page} ${style.paper}`}>
                <header className={style.masthead}>
                    <h1>The Astro Times</h1>
                    <nav aria-label='Weeks'>
                        <Link to={weekOf(-1)} aria-label='Week before'>
                            ‹
                        </Link>
                        <span>{weekTitle(start, today)}</span>
                        {!isNow && (
                            <>
                                <Link to={weekOf(1)} aria-label='Week after'>
                                    ›
                                </Link>
                                <Link to='/journal' className={style.now}>
                                    This week
                                </Link>
                            </>
                        )}
                    </nav>
                </header>
                <Week start={start} today={today} />
                {isNow && <World />}
            </div>
        </DashboardLayoutPage>
    );
}
