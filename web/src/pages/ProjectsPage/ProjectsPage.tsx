import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ProjectCard } from '../../components/Projects/ProjectCard';
import { ProjectForm } from '../../components/Projects/ProjectForm';
import { useProjectsApi } from '../../services/projects/useProjectsApi';
import { DashboardLayoutPage } from '../DashboardLayoutPage';
import forms from '../../common/css/forms.module.scss';
import style from '../../components/Projects/Projects.module.scss';

export function ProjectsPage() {
    const queryClient = useQueryClient();
    const { getProjects, createProject } = useProjectsApi();
    // A new key gives an empty form after each project that is saved
    const [formKey, setFormKey] = useState(0);

    const { data: projects = [], isLoading, isError } = useQuery(
        ['projects'],
        getProjects
    );
    const creating = useMutation(createProject, {
        onSuccess: () => setFormKey(key => key + 1),
        onSettled: () => queryClient.invalidateQueries(['projects']),
    });

    return (
        <DashboardLayoutPage loading={isLoading}>
            <div className={forms.page}>
                <header>
                    <h1>Projects</h1>
                    <p>Where you stopped in each one, and what comes next.</p>
                </header>
                {isError && (
                    <p>
                        Could not load your projects. Refresh the page to try
                        again.
                    </p>
                )}
                <div className={style.grid}>
                    {projects.map(project => (
                        <ProjectCard key={project.id} project={project} />
                    ))}
                </div>
                <ProjectForm
                    key={formKey}
                    title='Add a project'
                    saving={creating.isLoading}
                    onSave={creating.mutate}
                />
            </div>
        </DashboardLayoutPage>
    );
}
