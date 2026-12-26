import {
    DEFAULT_PROCRASTINATION_MINUTES,
    getProfile,
    setProcrastinationMinutes,
} from '@afk/shared';
import { db } from '../../config/firebase';
import { useUserId } from '../../hooks/useUserId';
import { notifyExtension } from '../extensionBridge';

export const useTimersApi = () => {
    const uid = useUserId();

    return {
        getMinutes: async () => {
            const profile = await getProfile(db, uid);
            return (
                profile?.procrastinationMinutes ?? DEFAULT_PROCRASTINATION_MINUTES
            );
        },
        updateMinutes: async (minutes: number) => {
            await setProcrastinationMinutes(db, uid, minutes);
            void notifyExtension();
        },
    };
};
