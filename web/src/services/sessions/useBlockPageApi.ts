import {
    effectiveSites,
    getProfile,
    procrastinate,
    stopProcrastinating,
} from '@afk/shared';
import { db } from '../../config/firebase';
import { useUserId } from '../../hooks/useUserId';
import { notifyExtension } from '../extensionBridge';

export interface IBlockedSite {
    id: string;
    url: string;
    minutes: number;
    /** When focus time ends, if it is on. */
    focusUntil: number | null;
}

export const useBlockPageApi = () => {
    const uid = useUserId();

    return {
        getBlockedSite: async (siteId: string): Promise<IBlockedSite | null> => {
            const profile = await getProfile(db, uid);
            const url = profile && effectiveSites(profile.sites)[siteId];
            return url
                ? {
                      id: siteId,
                      url,
                      minutes: profile.procrastinationMinutes,
                      focusUntil: profile.focusUntil,
                  }
                : null;
        },
        /** Resolves once the extension will let the user through. */
        startProcrastinating: async (site: IBlockedSite, content: string) => {
            await procrastinate(
                db,
                uid,
                { content, siteId: site.id, siteUrl: site.url },
                site.minutes,
                new Date()
            );
            await notifyExtension();
        },
        stopProcrastinating: async () => {
            await stopProcrastinating(db, uid);
            void notifyExtension();
        },
    };
};
