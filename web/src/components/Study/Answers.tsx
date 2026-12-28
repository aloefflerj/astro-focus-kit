import { Lesson, MAX_ANSWER, Sheet, StudyError } from '@afk/shared/study';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useUserId } from '../../hooks/useUserId';
import { useStudyApi } from '../../services/study/useStudyApi';
import { Reading } from './Reading';
import { TellClaude } from './TellClaude';
import { useDraft } from './useDraft';
import forms from '../../common/css/forms.module.scss';
import style from './Study.module.scss';

const count = (size: number) => size.toLocaleString('en-US');

interface Props {
    lesson: Lesson;
    sheet: Sheet;
    /** Also shown after the lesson turns out to be done, when this is gone. */
    onProblem: (problem: string) => void;
}

export function Answers({ lesson, sheet, onProblem }: Props) {
    const { id, status } = lesson;
    const uid = useUserId();
    const queryClient = useQueryClient();
    const { saveAnswers } = useStudyApi();
    const { answers, changed, change, clear } = useDraft(uid, id, sheet.answers);

    const saving = useMutation(
        ({ sent, ready }: { sent: string[]; ready: boolean }) =>
            saveAnswers(id, sent, ready),
        {
            onMutate: () => onProblem(''),
            onSuccess: (_, { sent, ready }) => {
                // Not read again first: if that failed, the old answers would show
                queryClient.setQueryData(['study', 'lesson', id], {
                    lesson: { ...lesson, status: ready ? 'waiting' : 'todo' },
                    sheet: { ...sheet, answers: sent },
                });
                clear(sent);
            },
            onError: error =>
                onProblem(
                    error instanceof StudyError
                        ? error.message
                        : 'Could not save. What you wrote is still here: try again.'
                ),
            onSettled: () => queryClient.invalidateQueries(['study']),
        }
    );

    const tooLong = answers.some(answer => answer.length > MAX_ANSWER);
    const complete = answers.every(answer => answer.trim() !== '');
    const busy = saving.isLoading || tooLong;
    const waiting = status === 'waiting' && !changed;

    return (
        <section className={`${forms.panel} ${style.form}`}>
            <h2>Your answers</h2>
            {sheet.questions.map(({ ask, code }, index) => (
                <div key={index} className={forms.field}>
                    <div id={`question-${index}`}>
                        <Reading>{ask}</Reading>
                    </div>
                    <textarea
                        aria-labelledby={`question-${index}`}
                        className={code ? style.code : ''}
                        spellCheck={!code}
                        rows={code ? 10 : 6}
                        value={answers[index]}
                        onChange={e => change(index, e.target.value)}
                    />
                    {answers[index].length > MAX_ANSWER && (
                        <p role='alert'>
                            {`${count(answers[index].length)} of ${count(MAX_ANSWER)} characters`}
                        </p>
                    )}
                </div>
            ))}
            <p>
                Use invented examples. Don't write private information about your
                work.
            </p>
            <div className={forms.row}>
                <button
                    className={forms.button}
                    disabled={busy || !complete || waiting}
                    onClick={() => saving.mutate({ sent: answers, ready: true })}
                >
                    Ready to check
                </button>
                <button
                    className={`${forms.button} ${forms.plain}`}
                    disabled={busy || !changed}
                    onClick={() => saving.mutate({ sent: answers, ready: false })}
                >
                    Save
                </button>
                <span role='status'>
                    {saving.isSuccess && !changed && 'Saved'}
                </span>
            </div>
            {waiting && <TellClaude say='Check my answers in Astro' />}
        </section>
    );
}

export function DoneAnswers({ sheet }: { sheet: Sheet }) {
    return (
        <section className={`${forms.panel} ${style.form}`}>
            <h2>Your answers</h2>
            {sheet.questions.map(({ ask, code }, index) => (
                <div key={index}>
                    <Reading>{ask}</Reading>
                    {code ? (
                        <pre className={style.code}>{sheet.answers[index]}</pre>
                    ) : (
                        <p className={style.answer}>{sheet.answers[index]}</p>
                    )}
                </div>
            ))}
        </section>
    );
}
