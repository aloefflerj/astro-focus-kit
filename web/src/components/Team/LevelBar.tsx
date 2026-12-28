import { LAST_LEVEL, levelOf, nameOfSwamper, Swamper } from '@afk/shared/team';
import style from './Team.module.scss';

/** Name, level and how far the next level is. */
export function LevelBar({ swamper, earned }: { swamper: Swamper; earned: number }) {
    const { level, into, size } = levelOf(earned);
    const name = nameOfSwamper(swamper);

    return (
        <div className={style.levelBar}>
            <p className={style.name}>
                <strong>{name}</strong>
                <span>Lv {level}</span>
            </p>
            <progress max={size} value={into} aria-label={`XP of ${name}`} />
            <p className={style.next}>
                {level === LAST_LEVEL
                    ? 'The last level!'
                    : `${size - into} XP to level ${level + 1}`}
            </p>
        </div>
    );
}
