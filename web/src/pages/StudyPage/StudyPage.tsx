import { toDayKey } from '@afk/shared';
import { openNow, StudyProfile, SubjectInput } from '@afk/shared/study';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { LessonRow } from '../../components/Study/LessonRow';
import { ProfileForm } from '../../components/Study/ProfileForm';
import { SubjectCard } from '../../components/Study/SubjectCard';
import { SubjectForm } from '../../components/Study/SubjectForm';
import { TellClaude } from '../../components/Study/TellClaude';
import { useStudyApi } from '../../services/study/useStudyApi';
import { DashboardLayoutPage } from '../DashboardLayoutPage';
import forms from '../../common/css/forms.module.scss';
import style from '../../components/Study/Study.module.scss';

function Subjects() {
    const queryClient = useQueryClient();
    const { getSubjects, getLessons, createSubject } = useStudyApi();
    // A new key gives an empty form after each subject that is saved
    const [formKey, setFormKey] = useState(0);
    const subjects = useQuery(['study', 'subjects'], getSubjects);
    const lessons = useQuery(['study', 'lessons'], getLessons);
    const creating = useMutation((input: SubjectInput) => createSubject(input), {
        onSuccess: () => setFormKey(key => key + 1),
        onSettled: () => queryClient.invalidateQueries(['study']),
    });

    if (!subjects.data || !lessons.data)
        return subjects.isError || lessons.isError ? (
            <p>Could not load your subjects. Refresh the page to try again.</p>
        ) : null;

    const now = openNow(lessons.data, toDayKey(new Date()));
    const waiting = lessons.data.filter(({ status }) => status === 'waiting');

    return (
        <>
            {now.length > 0 && (
                <section className={forms.panel}>
                    <h2>To do now</h2>
                    {now.map(lesson => (
                        <LessonRow key={lesson.id} lesson={lesson} />
                    ))}
                </section>
            )}
            {waiting.length > 0 && (
                <section className={forms.panel}>
                    <h2>Waiting for Claude</h2>
                    {waiting.map(lesson => (
                        <LessonRow key={lesson.id} lesson={lesson} />
                    ))}
                    <TellClaude say='Check my answers in Astro' />
                </section>
            )}
            <h2>Subjects</h2>
            {subjects.data.length === 0 && (
                <TellClaude say='Suggest subjects for me to study in Astro' />
            )}
            <div className={style.grid}>
                {subjects.data.map(subject => (
                    <SubjectCard
                        key={subject.id}
                        subject={subject}
                        lessons={lessons.data}
                    />
                ))}
            </div>
            <SubjectForm
                key={formKey}
                saving={creating.isLoading}
                onSave={creating.mutate}
            />
        </>
    );
}

export function StudyPage() {
    const queryClient = useQueryClient();
    const { getProfile, saveProfile } = useStudyApi();
    const [editing, setEditing] = useState(false);
    const { data: profile, isLoading, isError } = useQuery(
        ['study', 'profile'],
        getProfile
    );
    const saving = useMutation((input: StudyProfile) => saveProfile(input), {
        onSuccess: () => setEditing(false),
        onSettled: () => queryClient.invalidateQueries(['study', 'profile']),
    });

    return (
        <DashboardLayoutPage loading={isLoading}>
            <div className={forms.page}>
                <header className={style.head}>
                    <div>
                        <h1>Study</h1>
                        {profile && (
                            <p>
                                {`Studying for: ${profile.role} · ${profile.weekMinutes} min per week`}
                            </p>
                        )}
                    </div>
                    {profile && !editing && (
                        <button
                            className={`${forms.button} ${forms.plain}`}
                            onClick={() => setEditing(true)}
                        >
                            Edit profile
                        </button>
                    )}
                </header>
                {isError && (
                    <p>Could not load Study. Refresh the page to try again.</p>
                )}
                {profile === null && (
                    <>
                        <p>
                            Read short lessons made for you, answer from memory,
                            and find out what you got right and what was missing.
                            Claude writes and checks them, in a chat.
                        </p>
                        <TellClaude say='Help me set up Study in Astro' />
                    </>
                )}
                {(profile === null || (profile && editing)) && (
                    <ProfileForm
                        profile={profile}
                        saving={saving.isLoading}
                        onSave={saving.mutate}
                        onCancel={profile ? () => setEditing(false) : undefined}
                    />
                )}
                {profile && <Subjects />}
            </div>
        </DashboardLayoutPage>
    );
}
