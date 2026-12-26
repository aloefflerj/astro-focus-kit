import { Project, ProjectInput } from '@afk/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useProjectsApi } from '../../services/projects/useProjectsApi';
import { ProjectForm } from './ProjectForm';
import { ProjectSteps } from './ProjectSteps';
import forms from '../../common/css/forms.module.scss';
import style from './Projects.module.scss';

export function ProjectCard({ project }: { project: Project }) {
    const { id, name } = project;
    const queryClient = useQueryClient();
    const { updateProject, deleteProject } = useProjectsApi();
    const [editing, setEditing] = useState(false);
    const onSettled = () => queryClient.invalidateQueries(['projects']);

    const updating = useMutation(
        (input: ProjectInput) => updateProject(id, input),
        { onSuccess: () => setEditing(false), onSettled }
    );
    const deleting = useMutation(() => deleteProject(id), { onSettled });

    if (editing) {
        return (
            <ProjectForm
                title='Edit project'
                project={project}
                saving={updating.isLoading}
                onSave={updating.mutate}
                onCancel={() => setEditing(false)}
            />
        );
    }

    return (
        <section className={`${forms.panel} ${style.card}`}>
            <h2>{name}</h2>
            <ProjectSteps project={project} />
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
                        confirm(`Delete "${name}"?`) && deleting.mutate()
                    }
                >
                    Delete
                </button>
            </div>
        </section>
    );
}
