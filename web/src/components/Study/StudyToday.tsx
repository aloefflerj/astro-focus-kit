import { toDayKey } from '@afk/shared';
import { openNow } from '@afk/shared/study';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useStudyApi } from '../../services/study/useStudyApi';
import { LessonRow } from './LessonRow';
import forms from '../../common/css/forms.module.scss';

/** An extra on Today: with nothing to do, or when it fails, it isn't there. */
export function StudyToday() {
    const { getTodoLessons } = useStudyApi();
    const { data = [] } = useQuery(['study', 'todo'], getTodoLessons);
    const lessons = openNow(data, toDayKey(new Date()));
    if (lessons.length === 0) return null;

    return (
        <section className={forms.panel}>
            <h2>Study</h2>
            {lessons.map(lesson => (
                <LessonRow key={lesson.id} lesson={lesson} />
            ))}
            <Link to='/study'>See all of Study</Link>
        </section>
    );
}
