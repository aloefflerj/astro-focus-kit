import { Task } from '@afk/shared';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { queryClient } from '../../common/utils/queryClient';
import { Option } from '../../elements/Sidebar/Option';
import { useKeyDown } from '../../hooks/useKeyDown';
import { useModalContext } from '../../hooks/useModalContext';
import { useTasksApi } from '../../services/tasks/useTasksApi';
import style from './TaskOptions.module.scss';

type Props =
    | { action: 'create'; day: string; order: number }
    | { action: 'update'; task: Task };

export function TaskOptions(props: Props) {
    const saved = props.action === 'update' ? props.task : null;
    const [title, setTitle] = useState(saved?.title ?? '');
    const [description, setDescription] = useState(saved?.description ?? '');
    const { closeModal } = useModalContext();
    const { handleOnEnter, handleOnCtrlEnter } = useKeyDown();
    const { createTask, updateTask } = useTasksApi();

    const saveTask = useMutation(
        (input: { title: string; description: string }) =>
            props.action === 'create'
                ? createTask({ ...input, day: props.day, order: props.order })
                : updateTask(props.task.id, input),
        {
            onSuccess: () => {
                if (props.action === 'create') {
                    setTitle('');
                    setDescription('');
                }
                closeModal();
                queryClient.invalidateQueries(['tasks']);
            },
        }
    );

    const handleTaskForm = () => {
        if (saveTask.isLoading) return;
        if (title.trim().length === 0) {
            alert('Title cannot be empty');
            return;
        }
        saveTask.mutate({ title: title.trim(), description });
    };

    return (
        <div className={style.newTaskOptionForm}>
            <h3>New Task</h3>
            <input
                className='input'
                type='text'
                placeholder='type the title of the task'
                name='title'
                maxLength={200}
                value={title}
                onChange={e => setTitle(e.target.value)}
                onKeyDown={e => handleOnEnter(e, handleTaskForm)}
            />
            <textarea
                className='input'
                placeholder='type the description of the task'
                rows={10}
                name='description'
                maxLength={5000}
                value={description}
                onChange={e => setDescription(e.target.value)}
                onKeyDown={e => handleOnCtrlEnter(e, handleTaskForm)}
            />
            <button onClick={handleTaskForm}>
                <Option type='small' title='ADD' />
            </button>
        </div>
    );
}
