import {
    createRoutine,
    deleteRoutine,
    listRoutines,
    RoutineInput,
    setRoutineDone,
    updateRoutine,
} from '@afk/shared';
import { db } from '../../config/firebase';
import { useUserId } from '../../hooks/useUserId';
import { reward } from '../team/reward';
import { routinesChanged } from '../notifications/notificationsApi';

/** Reminders depend on the times. */
async function andTell<T>(work: Promise<T>): Promise<T> {
    const result = await work;
    routinesChanged();
    return result;
}

// The extension isn't told about routines: they never block sites
export const useRoutinesApi = () => {
    const uid = useUserId();

    return {
        getRoutines: () => listRoutines(db, uid),
        createRoutine: (input: RoutineInput) =>
            andTell(createRoutine(db, uid, input)),
        updateRoutine: (id: string, input: RoutineInput) =>
            andTell(updateRoutine(db, uid, id, input)),
        setRoutineDone: async (id: string, day: string, done: boolean) => {
            await setRoutineDone(db, uid, id, day, done);
            void reward(uid, { kind: 'routine', id, day }, done);
        },
        deleteRoutine: (id: string) => deleteRoutine(db, uid, id),
    };
};
