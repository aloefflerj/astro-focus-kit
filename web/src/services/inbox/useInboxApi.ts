import {
    addToInbox,
    deleteInboxItem,
    inboxToList,
    inboxToTask,
    listInbox,
    toDayKey,
} from '@afk/shared';
import { db } from '../../config/firebase';
import { useUserId } from '../../hooks/useUserId';
import { notifyExtension } from '../extensionBridge';

export const useInboxApi = () => {
    const uid = useUserId();

    return {
        getInbox: () => listInbox(db, uid),
        addToInbox: (text: string) => addToInbox(db, uid, text, new Date()),
        inboxToToday: async (id: string) => {
            await inboxToTask(db, uid, id, toDayKey(new Date()));
            void notifyExtension();
        },
        inboxToList: (id: string, listId: string) =>
            inboxToList(db, uid, id, listId, new Date()),
        deleteInboxItem: (id: string) => deleteInboxItem(db, uid, id),
    };
};
