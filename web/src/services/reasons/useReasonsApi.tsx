import { listReasons } from '@afk/shared';
import { db } from '../../config/firebase';
import { useUserId } from '../../hooks/useUserId';

export const useReasonsApi = () => {
    const uid = useUserId();
    return { getReasons: () => listReasons(db, uid) };
};
