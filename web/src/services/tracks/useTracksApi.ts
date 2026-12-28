import {
    createTrack,
    deleteTrack,
    listTracks,
    logTrack,
    loggedAfter,
    TrackInput,
    updateTrack,
} from '@afk/shared';
import { metToday } from '@afk/shared/team';
import { db } from '../../config/firebase';
import { useUserId } from '../../hooks/useUserId';
import { reward } from '../team/reward';

export const useTracksApi = () => {
    const uid = useUserId();

    return {
        getTracks: () => listTracks(db, uid),
        createTrack: (input: TrackInput) => createTrack(db, uid, input),
        updateTrack: (id: string, input: TrackInput) =>
            updateTrack(db, uid, id, input),
        logTrack: async (id: string, amount: number, day: string) => {
            await logTrack(db, uid, id, amount, day);
            void reward(uid, { kind: 'track', id, day }, async () => {
                const tracks = await listTracks(db, uid);
                const track = tracks.find(one => one.id === id);
                // Nobody can tell anymore whether that day's target was met
                if (track && loggedAfter(track, day)) return null;
                return !!track && metToday(track, day);
            });
        },
        deleteTrack: (id: string) => deleteTrack(db, uid, id),
    };
};
