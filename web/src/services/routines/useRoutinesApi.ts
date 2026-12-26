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

// The extension isn't told about routines: they never block sites
export const useRoutinesApi = () => {
    const uid = useUserId();

    return {
        getRoutines: () => listRoutines(db, uid),
        createRoutine: (input: RoutineInput) => createRoutine(db, uid, input),
        updateRoutine: (id: string, input: RoutineInput) =>
            updateRoutine(db, uid, id, input),
        setRoutineDone: (id: string, day: string, done: boolean) =>
            setRoutineDone(db, uid, id, day, done),
        deleteRoutine: (id: string) => deleteRoutine(db, uid, id),
    };
};
