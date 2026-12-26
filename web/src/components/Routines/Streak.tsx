import { Routine, routineStreak, toDayKey } from '@afk/shared';
import style from './Routines.module.scss';

/** Nothing until there are two in a row. */
export function Streak({ routine }: { routine: Routine }) {
    const streak = routineStreak(routine, toDayKey(new Date()));
    if (streak < 2) return null;
    return <span className={style.streak}>{streak} in a row</span>;
}
