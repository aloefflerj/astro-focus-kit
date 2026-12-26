export type TaskStatus = 'onCourse' | 'done' | 'todo';
export type TaskType = 'binary' | 'timer' | 'pomodoro';

/** `day` is a local YYYY-MM-DD date. Instants are epoch milliseconds. */
export interface Task {
  id: string;
  title: string;
  description: string;
  type: TaskType;
  status: TaskStatus;
  urgent: boolean;
  important: boolean;
  order: number;
  day: string;
  conclusionDate: number | null;
}

export interface Reason {
  id: string;
  content: string;
  siteId: string;
  siteUrl: string;
  createdAt: number;
}

export interface Profile {
  name: string;
  sites: Record<string, string>;
  procrastinationMinutes: number;
  procrastinatingUntil: number | null;
}

/** Everything the extension needs to decide what to block, without the network. */
export interface Snapshot {
  day: string;
  fetchedAt: number;
  sites: Record<string, string>;
  tasksTotal: number;
  tasksDone: number;
  procrastinationMinutes: number;
  procrastinatingUntil: number | null;
}

export type Decision =
  { action: 'allow' } | { action: 'block'; siteId: string };

export interface TaskMove {
  id: string;
  day: string;
  order: number;
}
