import { Lesson } from '@afk/shared/study';
import { Link } from 'react-router-dom';
import style from './Study.module.scss';

export function LessonRow({ lesson }: { lesson: Lesson }) {
    const { id, title, minutes } = lesson;
    return (
        <Link to={`/study/${id}`} className={style.lesson}>
            <strong>{title}</strong>
            <span>{minutes} min</span>
        </Link>
    );
}
