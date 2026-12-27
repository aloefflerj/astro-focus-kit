import { Goal, monthsDone, Project, Routine, routineStreak, Track } from '@afk/shared';
import { useQuery } from '@tanstack/react-query';
import { percentOf, progressText } from '../../common/utils/progress';
import { useProjectsApi } from '../../services/projects/useProjectsApi';
import { useRoutinesApi } from '../../services/routines/useRoutinesApi';
import { useTracksApi } from '../../services/tracks/useTracksApi';

export interface GoalLinks {
    projects: Project[];
    tracks: Track[];
    routines: Routine[];
}

/** Everything a goal can be linked to. */
export function useGoalLinks() {
    const { getProjects } = useProjectsApi();
    const { getTracks } = useTracksApi();
    const { getRoutines } = useRoutinesApi();
    const projects = useQuery(['projects'], getProjects);
    const tracks = useQuery(['tracks'], getTracks);
    const routines = useQuery(['routines'], getRoutines);

    return {
        links: {
            projects: projects.data ?? [],
            tracks: tracks.data ?? [],
            routines: routines.data ?? [],
        },
        isLoading: projects.isLoading || tracks.isLoading || routines.isLoading,
        isError: projects.isError || tracks.isError || routines.isError,
    };
}

export interface ProgressLine {
    text: string;
    /** Only for what has an amount to finish. */
    percent?: number;
}

/** A monthly one counts its turns in the goal's year, when it has any. */
function routineLine(routine: Routine, year: number, today: string): ProgressLine {
    const { done, total } = monthsDone(routine, year);
    if (total === 0)
        return { text: `${routine.name}: ${routineStreak(routine, today)} in a row` };
    return {
        text: `${routine.name}: ${progressText(done, total, 'months')}`,
        percent: percentOf(done, total),
    };
}

/** One line for each thing that moves the goal forward. Deleted ones are left out. */
export function progressLines(
    goal: Goal,
    { projects, tracks, routines }: GoalLinks,
    today: string
): ProgressLine[] {
    return [
        ...projects
            .filter(({ id }) => goal.projectIds.includes(id))
            .map(({ name, next }) => ({
                text: `${name}: ${next || 'no next step yet'}`,
            })),
        ...tracks
            .filter(({ id }) => goal.trackIds.includes(id))
            .map(({ name, done, total, unit }) => ({
                text: `${name}: ${progressText(done, total, unit)}`,
                percent: percentOf(done, total),
            })),
        ...routines
            .filter(({ id }) => goal.routineIds.includes(id))
            .map(routine => routineLine(routine, goal.year, today)),
    ];
}
