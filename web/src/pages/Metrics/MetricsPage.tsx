import { DashboardLayoutPage } from '../DashboardLayoutPage';
import { useTasksApi } from '../../services/tasks/useTasksApi';

import style from './MetricsPage.module.scss';
import { currentWeekDays } from '../../common/utils/currentWeekDays';
import { useQuery } from '@tanstack/react-query';
import { Chart } from '../../components/Charts/Chart';
import { useTaskChartsService } from '../../services/tasks/useTaskChartsService';
import { useReasonsApi } from '../../services/reasons/useReasonsApi';
import { useRasonsChartsService } from '../../services/reasons/useRasonsChartsService';

export function MetricsPage() {
    const { getTasks } = useTasksApi();
    const { getReasons } = useReasonsApi();

    const weekDays = currentWeekDays();
    const { handleMostProductiveWeekDays, handleMostProductiveHours } =
        useTaskChartsService();

    const { handleLeastProductiveHours, handleLeastProductiveWeekDays } =
        useRasonsChartsService();

    const options = { refetchOnWindowFocus: false, staleTime: 5 * 60_000 };
    const { data: tasks = [], isFetching: isFetchingTasks } = useQuery(
        ['tasks', 'all'],
        getTasks,
        options
    );
    const { data: reasons = [], isFetching: isFetchingReasons } = useQuery(
        ['reasons'],
        getReasons,
        options
    );

    return (
        <DashboardLayoutPage>
            <div className={style.metricsPage}>
                <h1>Metrics</h1>
                <div className={style.metricsContent}>
                    {!isFetchingTasks && !isFetchingReasons && (
                        <div className={style.chartsContent}>
                            <Chart
                                titleContent={'Most Productive Weekdays'}
                                data={handleMostProductiveWeekDays(tasks, weekDays)}
                            />
                            <Chart
                                titleContent={'Most Productive Hours'}
                                data={handleMostProductiveHours(tasks)}
                            />
                            <Chart
                                titleContent={'Most Procrastinating Weekdays'}
                                data={handleLeastProductiveWeekDays(reasons, weekDays)}
                            />
                            <Chart
                                titleContent={'Most Procrastinating Hours'}
                                data={handleLeastProductiveHours(reasons)}
                            />
                        </div>
                    )}
                </div>
            </div>
        </DashboardLayoutPage>
    );
}
