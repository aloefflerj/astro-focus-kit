import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { getWeekTitle } from '../../common/utils/getWeekTitle';
import { Timeline } from '../../components/Timeline/Timeline';
import { TimelineReasonsElement } from '../../components/Timeline/TimelineReasonsElement';
import { TimelineTasksElement } from '../../components/Timeline/TimelineTasksElement';
import { useReasonsApi } from '../../services/reasons/useReasonsApi';
import { useTasksApi } from '../../services/tasks/useTasksApi';
import { DashboardLayoutPage } from '../DashboardLayoutPage';
import style from './JournalPage.module.scss';

export function JournalPage() {
    const [elementVisibleByIndex, setElementVisibleByIndex] = useState<
        string | null
    >(null);
    const { getTasks } = useTasksApi();
    const { getReasons } = useReasonsApi();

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

    // Both lists arrive sorted by date, so the weeks are in order too
    const weeks = [...new Set(tasks.map(({ day }) => getWeekTitle(day)))];
    const reasonsWeeks = [
        ...new Set(reasons.map(({ createdAt }) => getWeekTitle(createdAt))),
    ];

    const getFinishedTasks = (week: string) =>
        tasks.filter(
            ({ day, status }) => getWeekTitle(day) === week && status === 'done'
        );

    const getUnfinishedTasks = (week: string) =>
        tasks.filter(
            ({ day, status }) => getWeekTitle(day) === week && status !== 'done'
        );

    const getReasonsByWeek = (week: string) =>
        reasons.filter(({ createdAt }) => getWeekTitle(createdAt) === week);

    return (
        <DashboardLayoutPage loading={isFetchingTasks || isFetchingReasons}>
            <h1>Your Journal by Week</h1>
            <div style={{ display: 'flex' }}>
                <h2>Tasks</h2>
                <Timeline>
                    {weeks.map((week, index) => (
                        <TimelineTasksElement
                            setElementVisibleByIndex={setElementVisibleByIndex}
                            key={`tasks-${index}`}
                            index={`tasks-${index}`}
                            finishedTasks={getFinishedTasks(week)}
                            unfinishedTasks={getUnfinishedTasks(week)}
                        >
                            <div className={style.cardContent}>
                                <span className={style.weekTitle}>{week}</span>
                                {`tasks-${index}` === elementVisibleByIndex && (
                                    <div className={style.tasksStatusWrapper}>
                                        <span className={style.tasksStatus}>
                                            Finished tasks:{' '}
                                            {getFinishedTasks(week).length}
                                        </span>
                                        <span className={style.tasksStatus}>
                                            Unfinished tasks:{' '}
                                            {getUnfinishedTasks(week).length}
                                        </span>
                                    </div>
                                )}
                            </div>
                        </TimelineTasksElement>
                    ))}
                </Timeline>
                <h2>Reasons</h2>
                <Timeline>
                    {reasonsWeeks.map((week, index) => (
                        <TimelineReasonsElement
                            setElementVisibleByIndex={setElementVisibleByIndex}
                            key={`reasons-${index}`}
                            index={`reasons-${index}`}
                            reasons={getReasonsByWeek(week)}
                        >
                            <div className={style.cardContent}>
                                <span className={style.weekTitle}>{week}</span>
                                {`reasons-${index}` ===
                                    elementVisibleByIndex && (
                                    <div className={style.reasonsStatusWrapper}>
                                        <span className={style.tasksStatus}>
                                            Reasons to Procrastinate: {getReasonsByWeek(week).length}
                                        </span>
                                    </div>
                                )}
                            </div>
                        </TimelineReasonsElement>
                    ))}
                </Timeline>
            </div>
        </DashboardLayoutPage>
    );
}
