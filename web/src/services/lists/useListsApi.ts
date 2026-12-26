import {
    addListItem,
    createList,
    deleteList,
    deleteListItems,
    listLists,
    renameList,
    setListItemDone,
} from '@afk/shared';
import { db } from '../../config/firebase';
import { useUserId } from '../../hooks/useUserId';

export const useListsApi = () => {
    const uid = useUserId();

    return {
        getLists: () => listLists(db, uid),
        createList: (name: string) => createList(db, uid, name, new Date()),
        renameList: (id: string, name: string) => renameList(db, uid, id, name),
        deleteList: (id: string) => deleteList(db, uid, id),
        addListItem: (listId: string, text: string) =>
            addListItem(db, uid, listId, text, new Date()),
        setListItemDone: (id: string, done: boolean) =>
            setListItemDone(db, uid, id, done),
        deleteListItems: (ids: string[]) => deleteListItems(db, uid, ids),
    };
};
