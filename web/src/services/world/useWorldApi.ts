import {
    addFence,
    addSheep,
    deleteFence,
    deleteSheep,
    getPicture,
    getWorld,
    NewSheep,
    renameFence,
} from '@afk/shared/world';
import { db } from '../../config/firebase';
import { useUserId } from '../../hooks/useUserId';

export const useWorldApi = () => {
    const uid = useUserId();

    return {
        getWorld: () => getWorld(db, uid),
        addFence: (plot: number, name: string) =>
            addFence(db, uid, { plot, name }, new Date()),
        renameFence: (plot: number, name: string) =>
            renameFence(db, uid, { plot, name }),
        deleteFence: (plot: number) => deleteFence(db, uid, plot),
        addSheep: (sheep: NewSheep) => addSheep(db, uid, sheep, new Date()),
        getPicture: (id: number) => getPicture(db, uid, id),
        deleteSheep: (id: number) => deleteSheep(db, uid, [id]),
    };
};
