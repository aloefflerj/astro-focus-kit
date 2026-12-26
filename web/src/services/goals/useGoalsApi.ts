import {
    createGoal,
    deleteGoal,
    GoalInput,
    listGoals,
    setGoalDone,
    updateGoal,
} from '@afk/shared';
import { db } from '../../config/firebase';
import { useUserId } from '../../hooks/useUserId';

export const useGoalsApi = () => {
    const uid = useUserId();

    return {
        getGoals: () => listGoals(db, uid),
        createGoal: (input: GoalInput) => createGoal(db, uid, input),
        updateGoal: (id: string, input: GoalInput) =>
            updateGoal(db, uid, id, input),
        setGoalDone: (id: string, done: boolean) =>
            setGoalDone(db, uid, id, done),
        deleteGoal: (id: string) => deleteGoal(db, uid, id),
    };
};
