import {
    createProject,
    deleteProject,
    finishStep,
    listProjects,
    ProjectInput,
    updateProject,
} from '@afk/shared';
import { db } from '../../config/firebase';
import { useUserId } from '../../hooks/useUserId';

export const useProjectsApi = () => {
    const uid = useUserId();

    return {
        getProjects: () => listProjects(db, uid),
        createProject: (input: ProjectInput) =>
            createProject(db, uid, input, new Date()),
        updateProject: (id: string, input: ProjectInput) =>
            updateProject(db, uid, id, input, new Date()),
        finishStep: (id: string, step: { finished: string; next: string }) =>
            finishStep(db, uid, id, step, new Date()),
        deleteProject: (id: string) => deleteProject(db, uid, id),
    };
};
