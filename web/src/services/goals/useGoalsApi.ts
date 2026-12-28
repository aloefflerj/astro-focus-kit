import {
    createGoal,
    deleteGoal,
    GoalInput,
    listGoals,
    setGoalDone,
    toDayKey,
    updateGoal,
} from '@afk/shared';
import { db } from '../../config/firebase';
import { useUserId } from '../../hooks/useUserId';
import { reward } from '../team/reward';

export const useGoalsApi = () => {
    const uid = useUserId();

    return {
        getGoals: () => listGoals(db, uid),
        createGoal: (input: GoalInput) => createGoal(db, uid, input),
        updateGoal: (id: string, input: GoalInput) =>
            updateGoal(db, uid, id, input),
        setGoalDone: async (id: string, done: boolean) => {
            await setGoalDone(db, uid, id, done);
            const day = toDayKey(new Date());
            void reward(uid, { kind: 'goal', id, day }, done);
        },
        deleteGoal: (id: string) => deleteGoal(db, uid, id),
    };
};
