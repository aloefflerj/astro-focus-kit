import { World } from '@afk/shared/world';
import { useEffect, useRef, useState } from 'react';
import { useVisitsApi } from '../../services/world/useVisitsApi';

/**
 * Keeps what visitors see the same as the open fences. It runs when the planet
 * loads and after every change, one at a time and always with the latest.
 */
export function useSharing(world: World | undefined) {
    const { shareWorld } = useVisitsApi();
    const next = useRef<World>();
    const running = useRef(false);
    const [state, setState] = useState<'idle' | 'working' | 'failed'>('idle');

    const run = async () => {
        if (running.current) return;
        running.current = true;
        setState('working');
        try {
            while (next.current) {
                const world = next.current;
                next.current = undefined;
                await shareWorld(world);
            }
            setState('idle');
        } catch (error) {
            console.error(error);
            setState('failed');
        } finally {
            running.current = false;
        }
    };

    const share = () => {
        next.current = world;
        void run();
    };

    useEffect(() => {
        if (world) share();
    }, [world]);

    return { state, retry: share };
}
