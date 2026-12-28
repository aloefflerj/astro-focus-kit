import { Feedback } from '@afk/shared/study';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Answers, DoneAnswers } from '../../components/Study/Answers';
import { Reading, SafeLink } from '../../components/Study/Reading';
import { useStudyApi } from '../../services/study/useStudyApi';
import { DashboardLayoutPage } from '../DashboardLayoutPage';
import forms from '../../common/css/forms.module.scss';
import style from '../../components/Study/Study.module.scss';

function FeedbackPanel({ feedback, again }: { feedback: Feedback; again: boolean }) {
    const parts = [
        ['Right', feedback.right],
        ['Missing', feedback.missing],
        ['Example', feedback.example],
    ].filter(([, text]) => text);

    return (
        <section className={`${forms.panel} ${style.form}`}>
            <h2>What Claude thought</h2>
            {again && (
                <p>
                    <strong>Try again</strong>
                </p>
            )}
            {parts.map(([title, text]) => (
                <div key={title}>
                    <h3>{title}</h3>
                    <Reading>{text}</Reading>
                </div>
            ))}
        </section>
    );
}

function LessonView({ id }: { id: string }) {
    const { getLesson } = useStudyApi();
    const [problem, setProblem] = useState('');
    const { data, isLoading, isError } = useQuery(['study', 'lesson', id], () =>
        getLesson(id)
    );

    return (
        <DashboardLayoutPage loading={isLoading}>
            <div className={forms.page}>
                <Link to='/study'>‹ Study</Link>
                {isError && !data && (
                    <p>Could not load the lesson. Refresh the page to try again.</p>
                )}
                {data === null && <p>This lesson isn't here anymore.</p>}
                {data && (
                    <>
                        <header>
                            <h1>{data.lesson.title}</h1>
                            <p>{data.lesson.minutes} min</p>
                        </header>
                        {data.sheet.reading && (
                            <section className={forms.panel}>
                                <Reading>{data.sheet.reading}</Reading>
                            </section>
                        )}
                        {data.sheet.sources.length > 0 && (
                            <section className={`${forms.panel} ${style.form}`}>
                                <h2>Sources</h2>
                                <ul>
                                    {data.sheet.sources.map(({ title, url }, i) => (
                                        <li key={i}>
                                            <SafeLink href={url}>{title}</SafeLink>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}
                        {data.sheet.feedback && (
                            <FeedbackPanel
                                feedback={data.sheet.feedback}
                                again={data.lesson.status === 'todo'}
                            />
                        )}
                        {data.lesson.status === 'done' ? (
                            <DoneAnswers sheet={data.sheet} />
                        ) : (
                            <Answers {...data} onProblem={setProblem} />
                        )}
                    </>
                )}
                {problem && <p role='alert'>{problem}</p>}
            </div>
        </DashboardLayoutPage>
    );
}

export function LessonPage() {
    const { lessonId = '' } = useParams();
    // What was typed for one lesson must not stay for another
    return <LessonView key={lessonId} id={lessonId} />;
}
