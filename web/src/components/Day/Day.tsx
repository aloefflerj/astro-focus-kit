import { Droppable } from '@hello-pangea/dnd';

import { Task } from '../Tasks/Task';
import { TaskList } from '../Tasks/TaskList';
import style from './Day.module.scss';
import { DayHeader } from './DayHeader';
import { Task as TaskData } from '@afk/shared';
import { NewTaskButton } from '../../elements/Buttons/NewTaskButton';
import { Modal } from '../Modal/Modal';
import { TaskOptions } from '../Tasks/TaskOptions';
import { useModalContext } from '../../hooks/useModalContext';

interface Props {
    weekDay: string;
    monthDay: string;
    date: string;
    today: boolean;
    tasks: TaskData[];
    loading: boolean;
}

export function Day({
    weekDay,
    monthDay,
    date,
    today,
    tasks,
    loading,
}: Props) {
    const { openModal } = useModalContext();

    return (
        <div className={`${style.day} ${loading && style.loading}`} id='test'>
            <DayHeader weekDay={weekDay} monthDay={monthDay} today={today} />
            <Droppable droppableId={date}>
                {provided => (
                    <div
                        ref={provided.innerRef}
                        {...provided.droppableProps}
                        className={style.droppableArea}
                    >
                        <TaskList>
                            {tasks.map((task, index) => (
                                <li key={task.id}>
                                    <Task
                                        task={task}
                                        key={task.id}
                                        index={index}
                                    />
                                </li>
                            ))}
                            {provided.placeholder}
                        </TaskList>
                    </div>
                )}
            </Droppable>
            <div className={style.dayButton} onClick={e => openModal(e, date)}>
                <NewTaskButton />
            </div>
            <Modal modalId={date}>
                <TaskOptions
                    action='create'
                    day={date}
                    order={Math.max(-1, ...tasks.map(({ order }) => order)) + 1}
                />
            </Modal>
        </div>
    );
}
