import {
    createTrack,
    deleteTrack,
    listTracks,
    logTrack,
    toDayKey,
    TrackInput,
    updateTrack,
} from '@afk/shared';
import { db } from '../../config/firebase';
import { useUserId } from '../../hooks/useUserId';

export const useTracksApi = () => {
    const uid = useUserId();

    return {
        getTracks: () => listTracks(db, uid),
        createTrack: (input: TrackInput) => createTrack(db, uid, input),
        updateTrack: (id: string, input: TrackInput) =>
            updateTrack(db, uid, id, input),
        logTrack: (id: string, amount: number) =>
            logTrack(db, uid, id, amount, toDayKey(new Date())),
        deleteTrack: (id: string) => deleteTrack(db, uid, id),
    };
};
