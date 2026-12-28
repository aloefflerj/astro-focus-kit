import { toDayKey } from '@afk/shared';
import { useQuery } from '@tanstack/react-query';
import { DayHours } from '../../components/Metrics/DayHours';
import { RoutineWeeks } from '../../components/Metrics/RoutineWeeks';
import { Sky } from '../../components/Metrics/Sky';
import { ThisWeek } from '../../components/Metrics/ThisWeek';
import { TopSites } from '../../components/Metrics/TopSites';
import {
    hours,
    routineWeeks,
    topSites,
    weekSummary,
} from '../../services/metrics/metrics';
import { useAppointmentsApi } from '../../services/calendar/useAppointmentsApi';
import { useReasonsApi } from '../../services/reasons/useReasonsApi';
import { useRoutinesApi } from '../../services/routines/useRoutinesApi';
import { useTasksApi } from '../../services/tasks/useTasksApi';
import { DashboardLayoutPage } from '../DashboardLayoutPage';
import forms from '../../common/css/forms.module.scss';
import style from '../../components/Metrics/Metrics.module.scss';

export function MetricsPage() {
    const { getTasks } = useTasksApi();
    const { getReasons } = useReasonsApi();
    const { getRoutines } = useRoutinesApi();
    const { getAppointments } = useAppointmentsApi();

    // Everything is read at once, so not again on each visit
    const options = { refetchOnWindowFocus: false, staleTime: 5 * 60_000 };
    const tasks = useQuery(['tasks', 'all'], getTasks, options);
    const reasons = useQuery(['reasons'], getReasons, options);
    const routines = useQuery(['routines'], getRoutines, options);
    const appointments = useQuery(['appointments'], getAppointments, options);
    const all = [tasks, reasons, routines, appointments];

    const today = toDayKey(new Date());
    const failed = all.some(({ isError }) => isError);
    const loading = all.some(({ isLoading }) => isLoading);

    return (
        <DashboardLayoutPage>
            <div className={forms.page}>
                <h1>Metrics</h1>
                {failed && (
                    <p>Could not load your metrics. Refresh the page to try again.</p>
                )}
                {!failed && loading && <p>Counting your stars…</p>}
                {!failed && tasks.data && reasons.data && routines.data && appointments.data && (
                    <>
                        <Sky
                            tasks={tasks.data}
                            routines={routines.data}
                            appointments={appointments.data}
                            today={today}
                        />
                        <ThisWeek
                            summary={weekSummary(
                                tasks.data,
                                routines.data,
                                reasons.data,
                                today
                            )}
                        />
                        <DayHours all={hours(tasks.data, reasons.data)} />
                        <div className={style.columns}>
                            <RoutineWeeks
                                routines={routineWeeks(routines.data, today)}
                            />
                            <TopSites sites={topSites(reasons.data)} />
                        </div>
                    </>
                )}
            </div>
        </DashboardLayoutPage>
    );
}
