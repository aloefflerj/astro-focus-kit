import { choosePartner, getTeam, Swamper } from '@afk/shared/team';
import { db } from '../../config/firebase';
import { useUserId } from '../../hooks/useUserId';

export const useTeamApi = () => {
    const uid = useUserId();

    return {
        getTeam: () => getTeam(db, uid),
        choosePartner: (swamper: Swamper) => choosePartner(db, uid, swamper),
    };
};
