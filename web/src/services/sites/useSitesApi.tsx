import { addSite, getProfile, removeSite, updateSite } from '@afk/shared';
import { db } from '../../config/firebase';
import { useUserId } from '../../hooks/useUserId';
import { notifyExtension } from '../extensionBridge';

export interface ISite {
    id: string;
    url: string;
}

export const useSitesApi = () => {
    const uid = useUserId();

    return {
        getSitesConfig: async (): Promise<ISite[]> => {
            const profile = await getProfile(db, uid);
            return Object.entries(profile?.sites ?? {})
                .map(([id, url]) => ({ id, url }))
                .sort((a, b) => a.url.localeCompare(b.url));
        },
        createNewSiteConfig: async (url: string) => {
            await addSite(db, uid, url);
            void notifyExtension();
        },
        removeSiteConfig: async (siteId: string) => {
            await removeSite(db, uid, siteId);
            void notifyExtension();
        },
        updateSiteConfig: async (siteId: string, url: string) => {
            await updateSite(db, uid, siteId, url);
            void notifyExtension();
        },
    };
};
