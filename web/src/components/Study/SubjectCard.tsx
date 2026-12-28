import {
    Lesson,
    Move,
    nextMove,
    progressOf,
    Subject,
    SubjectInput,
} from '@afk/shared/study';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useStudyApi } from '../../services/study/useStudyApi';
import { SubjectForm } from './SubjectForm';
import { TellClaude } from './TellClaude';
import forms from '../../common/css/forms.module.scss';
import style from './Study.module.scss';

/** Answers are at the top of the page, with the lessons that are open. */
const SAY: Record<Move, ((name: string) => string) | null> = {
    check: name => `Write my starting check for "${name}"`,
    plan: name => `Plan my lessons for "${name}"`,
    lesson: name => `Write my next lesson for "${name}"`,
    answer: null,
    verdict: null,
};

function Progress({ subject, lessons }: { subject: Subject; lessons: Lesson[] }) {
    const { done, total } = progressOf(subject, lessons);
    if (subject.status === 'new') return <p>Starting check to do</p>;
    if (subject.status === 'known') return <p>Known</p>;
    if (subject.status === 'done') return <p>Done</p>;
    if (total === 0) return <p>Ready for a plan</p>;
    const text = `${done} of ${total} lessons`;
    return (
        <>
            <p>{text}</p>
            <progress
                className={forms.bar}
                value={done}
                max={total}
                aria-label={text}
            />
        </>
    );
}

export function SubjectCard({
    subject,
    lessons,
}: {
    subject: Subject;
    lessons: Lesson[];
}) {
    const { id, name, why, plan } = subject;
    const queryClient = useQueryClient();
    const { updateSubject, deleteSubject } = useStudyApi();
    const [editing, setEditing] = useState(false);
    const onSettled = () => queryClient.invalidateQueries(['study']);

    const updating = useMutation(
        (input: SubjectInput) => updateSubject(id, input),
        { onSuccess: () => setEditing(false), onSettled }
    );
    const deleting = useMutation(() => deleteSubject(id), { onSettled });

    if (editing) {
        return (
            <SubjectForm
                subject={subject}
                saving={updating.isLoading}
                onSave={updating.mutate}
                onCancel={() => setEditing(false)}
            />
        );
    }

    const move = nextMove(subject, lessons);
    const say = move && SAY[move]?.(name);
    const written = (step: number) =>
        lessons.find(one => one.subjectId === id && one.step === step);

    return (
        <section className={`${forms.panel} ${style.card}`}>
            <h3>{name}</h3>
            {why && <p>{why}</p>}
            <Progress subject={subject} lessons={lessons} />
            {plan.length > 0 && (
                <ol>
                    {plan.map((title, step) => {
                        const lesson = written(step);
                        return (
                            <li key={step}>
                                {lesson ? (
                                    <Link to={`/study/${lesson.id}`}>{title}</Link>
                                ) : (
                                    title
                                )}
                                {lesson?.status === 'done' && ' ✓'}
                            </li>
                        );
                    })}
                </ol>
            )}
            {say && <TellClaude say={say} />}
            <div className={`${forms.row} ${style.manage}`}>
                <button
                    className={`${forms.button} ${forms.plain}`}
                    aria-label={`Edit ${name}`}
                    onClick={() => setEditing(true)}
                >
                    Edit
                </button>
                <button
                    className={`${forms.button} ${forms.plain}`}
                    aria-label={`Delete ${name}`}
                    disabled={deleting.isLoading}
                    onClick={() =>
                        confirm(`Delete "${name}" and its lessons?`) &&
                        deleting.mutate()
                    }
                >
                    Delete
                </button>
            </div>
        </section>
    );
}
