import {
    createTask,
    deleteTask,
    listTasks,
    listTasksBetween,
    moveTasks,
    setTaskDone,
    TaskMove,
    toDayKey,
    updateTask,
} from '@afk/shared';
import { db } from '../../config/firebase';
import { useUserId } from '../../hooks/useUserId';
import { notifyExtension } from '../extensionBridge';
import { reward } from '../team/reward';

export const useTasksApi = () => {
    const uid = useUserId();

    return {
        getTasks: () => listTasks(db, uid),
        getTasksBetween: (fromDay: string, toDay: string) =>
            listTasksBetween(db, uid, fromDay, toDay),
        createTask: async (input: {
            title: string;
            description: string;
            day: string;
            order: number;
        }) => {
            await createTask(db, uid, input);
            void notifyExtension();
        },
        updateTask: async (
            id: string,
            input: { title: string; description: string }
        ) => {
            await updateTask(db, uid, id, input);
            void notifyExtension();
        },
        setTaskDone: async (id: string, done: boolean) => {
            const now = new Date();
            await setTaskDone(db, uid, id, done, now);
            void notifyExtension();
            void reward(uid, { kind: 'task', id, day: toDayKey(now) }, done);
        },
        deleteTask: async (id: string) => {
            await deleteTask(db, uid, id);
            void notifyExtension();
        },
        moveTasks: async (moves: TaskMove[]) => {
            await moveTasks(db, uid, moves);
            void notifyExtension();
        },
    };
};
