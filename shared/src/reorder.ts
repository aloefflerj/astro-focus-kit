import type { Task, TaskMove } from './types';

const byOrder = (a: Task, b: Task) => a.order - b.order;

/** The changes needed to drop a task at a position. Unaffected tasks are left out. */
export function reorder(
  tasks: Task[],
  taskId: string,
  toDay: string,
  toIndex: number
): TaskMove[] {
  const moved = tasks.find(({ id }) => id === taskId);
  if (!moved) return [];

  const others = tasks.filter(({ id }) => id !== taskId);
  const dayTasks = (day: string) =>
    others.filter((task) => task.day === day).sort(byOrder);

  const days = new Map([[moved.day, dayTasks(moved.day)]]);
  const destination = dayTasks(toDay);
  destination.splice(toIndex, 0, moved);
  days.set(toDay, destination);

  return [...days]
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([day, list]) =>
      list
        .map((task, order) => ({ task, move: { id: task.id, day, order } }))
        .filter(
          ({ task, move }) => task.day !== move.day || task.order !== move.order
        )
        .map(({ move }) => move)
    );
}
