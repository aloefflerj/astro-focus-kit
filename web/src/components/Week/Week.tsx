import { reorder, Task, TaskMove } from '@afk/shared';
import { DragDropContext, DropResult } from '@hello-pangea/dnd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import moment from 'moment';
import { currentWeekDays } from '../../common/utils/currentWeekDays';
import { useTasksApi } from '../../services/tasks/useTasksApi';
import { useEvents } from '../Calendar/useEvents';
import { Day } from '../Day/Day';
import style from './Week.module.scss';

function applyMoves(tasks: Task[], moves: TaskMove[]): Task[] {
  const byId = new Map(moves.map(move => [move.id, move]));
  return tasks.map(task => ({ ...task, ...byId.get(task.id) }));
}

export function Week() {
  const queryClient = useQueryClient();
  const { getTasksBetween, moveTasks } = useTasksApi();

  const weekDays = currentWeekDays();
  const fromDay = weekDays[0].date;
  const toDay = weekDays[6].date;
  const queryKey = ['tasks', 'week', fromDay];

  const { data: tasks = [], isFetching, isError } = useQuery(
    queryKey,
    () => getTasksBetween(fromDay, toDay),
    { refetchOnWindowFocus: false }
  );

  const { data: events } = useEvents(fromDay, toDay);

  const reordering = useMutation(moveTasks, {
    onMutate: (moves: TaskMove[]) => {
      queryClient.setQueryData<Task[]>(queryKey, (current = []) =>
        applyMoves(current, moves)
      );
      return { before: tasks };
    },
    onError: (_error, _moves, context) => {
      queryClient.setQueryData(queryKey, context?.before);
      alert('Could not save. Try again.');
      // The board may be out of date, for example if a task was deleted in another tab
      queryClient.invalidateQueries(['tasks']);
    },
    onSuccess: () => queryClient.invalidateQueries(['tasks', 'all']),
  });

  const tasksOf = (day: string) =>
    tasks.filter(task => task.day === day).sort((a, b) => a.order - b.order);

  const onDragEnd = ({ destination, draggableId }: DropResult): void => {
    if (!destination) return;
    const moves = reorder(
      tasks,
      draggableId,
      destination.droppableId,
      destination.index
    );
    if (moves.length > 0) reordering.mutate(moves);
  };

  if (isError) return <p>Could not load your tasks. Refresh the page to try again.</p>;

  return (
    <DragDropContext onDragEnd={onDragEnd}>
      <div className={style.week}>
        {weekDays.map(day => (
          <div
            key={day.date}
            className={day.date < moment().format('YYYY-MM-DD') ? style.past : ''}
          >
            <Day
              weekDay={day.weekDay.toUpperCase()}
              monthDay={day.monthDay}
              date={day.date}
              tasks={tasksOf(day.date)}
              events={events ?? []}
              today={day.date === moment().format('YYYY-MM-DD')}
              loading={isFetching || reordering.isLoading}
            />
          </div>
        ))}
      </div>
    </DragDropContext>
  );
}
