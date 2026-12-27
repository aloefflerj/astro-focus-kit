import { Sheep, World } from '@afk/shared/world';
import {
    getSharedPicture,
    MAX_SHARED_BYTES,
    reportPicture,
    shareWorld,
    visitPlanet,
} from '@afk/shared/visits';
import { shrinkPicture } from '../../common/utils/shrinkPicture';
import { db } from '../../config/firebase';
import { useUserId } from '../../hooks/useUserId';

/** Visitors get a smaller copy, because each one takes space twice. */
const forVisitors = async (picture: Uint8Array) => {
    const small = await shrinkPicture(new Blob([picture as BlobPart]), {
        maxBytes: MAX_SHARED_BYTES,
        maxSide: 1024,
    });
    return new Uint8Array(await small.arrayBuffer());
};

export const useVisitsApi = () => {
    const uid = useUserId();

    return {
        shareWorld: (world: World) => shareWorld(db, uid, world, forVisitors),
        visitPlanet: (last: string | null) =>
            visitPlanet(db, uid, last, Math.random()),
        getSharedPicture: (planet: string, sheep: Sheep) =>
            getSharedPicture(db, planet, sheep),
        reportPicture: (planet: string, sheep: Sheep) =>
            reportPicture(db, uid, planet, sheep, new Date()),
    };
};
