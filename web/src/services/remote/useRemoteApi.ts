import { askToOpen, getRemote } from '@afk/shared';
import { db } from '../../config/firebase';
import { useUserId } from '../../hooks/useUserId';

export const useRemoteApi = () => {
    const uid = useUserId();

    return {
        getRemote: () => getRemote(db, uid),
        askToOpen: (projectId: string) => askToOpen(db, uid, projectId),
    };
};
