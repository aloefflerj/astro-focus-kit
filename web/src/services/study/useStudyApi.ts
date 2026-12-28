import {
    createSubject,
    deleteSubject,
    getLesson,
    getStudyProfile,
    listLessons,
    listSubjects,
    listTodoLessons,
    saveAnswers,
    saveStudyProfile,
    StudyProfile,
    SubjectInput,
    updateSubject,
} from '@afk/shared/study';
import { db } from '../../config/firebase';
import { useUserId } from '../../hooks/useUserId';

/** XP comes only from Claude's check, so nothing here gives any. */
export const useStudyApi = () => {
    const uid = useUserId();

    return {
        getProfile: () => getStudyProfile(db, uid),
        saveProfile: (profile: StudyProfile) =>
            saveStudyProfile(db, uid, profile),
        getSubjects: () => listSubjects(db, uid),
        createSubject: (input: SubjectInput) =>
            createSubject(db, uid, input, new Date()),
        updateSubject: (id: string, input: SubjectInput) =>
            updateSubject(db, uid, id, input),
        deleteSubject: (id: string) => deleteSubject(db, uid, id),
        getLessons: () => listLessons(db, uid),
        getTodoLessons: () => listTodoLessons(db, uid),
        getLesson: (id: string) => getLesson(db, uid, id),
        saveAnswers: (id: string, answers: string[], ready: boolean) =>
            saveAnswers(db, uid, id, answers, ready, new Date()),
    };
};
