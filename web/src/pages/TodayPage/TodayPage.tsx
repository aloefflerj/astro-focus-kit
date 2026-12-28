import { dayKeyOf, dayNumber, planTrack, Task, toDayKey } from '@afk/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import moment from 'moment';
import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { DayCalendar } from '../../components/Calendar/DayCalendar';
import { QuickCapture } from '../../components/Inbox/QuickCapture';
import { ProjectSteps } from '../../components/Projects/ProjectSteps';
import { DayRoutines } from '../../components/Routines/DayRoutines';
import { Partner } from '../../components/Team/Partner';
import { StudyToday } from '../../components/Study/StudyToday';
import { LogTrack } from '../../components/Tracks/LogTrack';
import { planText, yesterdayText } from '../../components/Tracks/planText';
import { useProjectsApi } from '../../services/projects/useProjectsApi';
import { useTasksApi } from '../../services/tasks/useTasksApi';
import { useTracksApi } from '../../services/tracks/useTracksApi';
import { DashboardLayoutPage } from '../DashboardLayoutPage';
import forms from '../../common/css/forms.module.scss';
import style from './TodayPage.module.scss';

interface DayProps {
    /** The day being filled in: today, or yesterday. */
    day: string;
    isToday: boolean;
}

function DayTasks({ day, isToday }: DayProps) {
    const queryClient = useQueryClient();
    const { getTasksBetween, setTaskDone, createTask } = useTasksApi();
    const [title, setTitle] = useState('');
    const onSettled = () => queryClient.invalidateQueries(['tasks']);

    const { data: tasks = [], isLoading, isError } = useQuery(
        ['tasks', 'day', day],
        () => getTasksBetween(day, day)
    );
    const finishing = useMutation(
        ({ id, status }: Task) => setTaskDone(id, status !== 'done'),
        { onSettled }
    );
    const creating = useMutation(createTask, {
        onSuccess: () => setTitle(''),
        onSettled,
    });

    const onSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (title.trim() === '') return;
        creating.mutate({
            title: title.trim(),
            description: '',
            day,
            order: Math.max(-1, ...tasks.map(({ order }) => order)) + 1,
        });
    };

    return (
        <section className={`${forms.panel} ${style.tasks}`}>
            <h2>Tasks</h2>
            {isError && (
                <p>Could not load your tasks. Refresh the page to try again.</p>
            )}
            {!isLoading && !isError && tasks.length === 0 && (
                <p>
                    {isToday
                        ? 'Nothing here yet. What matters most today?'
                        : 'There were no tasks yesterday.'}
                </p>
            )}
            <ul>
                {tasks.map(task => (
                    <li key={task.id}>
                        <label className={forms.check}>
                            <input
                                type='checkbox'
                                checked={task.status === 'done'}
                                disabled={finishing.isLoading}
                                onChange={() => finishing.mutate(task)}
                            />
                            <span
                                className={
                                    task.status === 'done' ? style.done : ''
                                }
                            >
                                {task.title}
                            </span>
                        </label>
                    </li>
                ))}
            </ul>
            <form className={style.add} onSubmit={onSubmit}>
                <label className={forms.field}>
                    {isToday
                        ? 'New task for today'
                        : 'Something else you did yesterday'}
                    <input
                        value={title}
                        maxLength={200}
                        onChange={e => setTitle(e.target.value)}
                    />
                </label>
                <button
                    className={forms.button}
                    disabled={
                        title.trim() === '' ||
                        creating.isLoading ||
                        isLoading ||
                        isError
                    }
                >
                    Add
                </button>
            </form>
        </section>
    );
}

function DayTracks({ day, isToday }: DayProps) {
    const { getTracks } = useTracksApi();
    const { data: tracks = [], isLoading, isError } = useQuery(
        ['tracks'],
        getTracks
    );
    const planned = tracks
        .map(track => ({ track, plan: planTrack(track, day) }))
        // What was finished on the day stays, so that it can still be undone
        .filter(
            ({ plan }) =>
                plan.logged > 0 ||
                plan.status === 'study' ||
                plan.status === 'late'
        );

    return (
        <section className={forms.panel}>
            <h2>Study targets</h2>
            {isError && (
                <p>Could not load your tracks. Refresh the page to try again.</p>
            )}
            {!isLoading && !isError && planned.length === 0 && (
                <p>
                    No study planned for {isToday ? 'today' : 'yesterday'}.
                </p>
            )}
            <ul>
                {planned.map(({ track, plan }) => (
                    <li key={track.id} className={style.track}>
                        <p>
                            <strong>{track.name}</strong>
                            <br />
                            {isToday
                                ? planText(track, plan)
                                : yesterdayText(track, day)}
                        </p>
                        <LogTrack track={track} day={day} />
                    </li>
                ))}
            </ul>
            <Link to='/tracks'>
                {tracks.length === 0 ? 'Add your first track' : 'See all tracks'}
            </Link>
        </section>
    );
}

function LastProject() {
    const { getProjects } = useProjectsApi();
    const { data: projects, isError } = useQuery(['projects'], getProjects);
    const project = projects?.[0];

    return (
        <section className={`${forms.panel} ${style.project}`}>
            <h2>Pick up where you left off</h2>
            {isError && (
                <p>Could not load your projects. Refresh the page to try again.</p>
            )}
            {project && (
                <>
                    <h3>{project.name}</h3>
                    <ProjectSteps key={project.id} project={project} />
                </>
            )}
            {projects && (
                <Link to='/projects'>
                    {project ? 'See all projects' : 'Add your first project'}
                </Link>
            )}
        </section>
    );
}

export function TodayPage({ yesterday = false }: { yesterday?: boolean }) {
    const today = toDayKey(new Date());
    const day = yesterday ? dayKeyOf(dayNumber(today) - 1) : today;
    const isToday = !yesterday;

    return (
        <DashboardLayoutPage>
            {/* What was typed for one day must not stay for the other */}
            <div className={forms.page} key={day}>
                <header className={style.header}>
                    <h1>{isToday ? 'Today' : 'Yesterday'}</h1>
                    <span>{moment(day).format('dddd, D MMMM')}</span>
                    <Link to={isToday ? '/today/yesterday' : '/today'}>
                        {isToday ? '‹ Yesterday' : 'Back to today ›'}
                    </Link>
                </header>
                <Partner />
                {isToday && <QuickCapture />}
                <div className={style.columns}>
                    <DayTasks day={day} isToday={isToday} />
                    <DayCalendar day={day} isToday={isToday} />
                    <DayTracks day={day} isToday={isToday} />
                    {isToday && <StudyToday />}
                    <DayRoutines day={day} isToday={isToday} />
                    {isToday && <LastProject />}
                </div>
            </div>
        </DashboardLayoutPage>
    );
}
