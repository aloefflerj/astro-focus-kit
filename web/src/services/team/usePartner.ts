import { getTeam, Swamper } from '@afk/shared/team';
import { useQuery } from '@tanstack/react-query';
import { db } from '../../config/firebase';
import { useAuth } from '../../hooks/useAuth';

/**
 * Who to draw: the partner, or the wizard before one is chosen. Undefined until
 * that is known, so that the wizard doesn't show first and then someone else.
 * It also works signed out, where it is the wizard.
 */
export function usePartner(): Swamper | undefined {
    const { ready, uid } = useAuth();
    const { data: team, isError } = useQuery(['team'], () => getTeam(db, uid!), {
        enabled: !!uid,
        // The menu is drawn again on every page, which shouldn't read it each time
        staleTime: 5 * 60 * 1000,
    });
    if (team) return team.partner;
    const known = team === null || isError || (ready && !uid);
    return known ? 'astrowizzy' : undefined;
}
