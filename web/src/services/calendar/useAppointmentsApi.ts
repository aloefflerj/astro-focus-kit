import { toDayKey } from '@afk/shared';
import {
    listAppointments,
    setAppointmentDone,
    setCheckable,
} from '@afk/shared/appointments';
import { db } from '../../config/firebase';
import { useUserId } from '../../hooks/useUserId';
import { reward } from '../team/reward';

// The extension isn't told: like all events, they never block sites
export const useAppointmentsApi = () => {
    const uid = useUserId();

    return {
        getAppointments: () => listAppointments(db, uid),
        setCheckable: (series: string, checkable: boolean) =>
            setCheckable(db, uid, series, checkable),
        /** `day` is when the event began. */
        setAppointmentDone: async (id: string, day: string, done: boolean) => {
            await setAppointmentDone(db, uid, id, day, done);
            // Worth as much as a task, and with them in the limit of the day
            const today = toDayKey(new Date());
            void reward(
                uid,
                { kind: 'task', id: `${id}-${day}`, day: today },
                done
            );
        },
    };
};
