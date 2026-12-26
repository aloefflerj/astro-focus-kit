import { Goal, Project, Routine, routineStreak, Track } from '@afk/shared';
import { useQuery } from '@tanstack/react-query';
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

/** One line for each thing that moves the goal forward. Deleted ones are left out. */
export function progressLines(
    goal: Goal,
    { projects, tracks, routines }: GoalLinks,
    today: string
): string[] {
    return [
        ...projects
            .filter(({ id }) => goal.projectIds.includes(id))
            .map(({ name, next }) => `${name}: ${next || 'no next step yet'}`),
        ...tracks
            .filter(({ id }) => goal.trackIds.includes(id))
            .map(
                ({ name, done, total, unit }) =>
                    `${name}: ${done} of ${total} ${unit}`
            ),
        ...routines
            .filter(({ id }) => goal.routineIds.includes(id))
            .map(
                routine =>
                    `${routine.name}: ${routineStreak(routine, today)} in a row`
            ),
    ];
}
