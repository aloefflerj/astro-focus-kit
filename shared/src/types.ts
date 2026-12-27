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

/** Anything with an amount to finish: a book, a college subject, a course... */
export interface Track {
  id: string;
  name: string;
  /** What is counted, in the plural: "pages", "topics", "lessons". */
  unit: string;
  total: number;
  done: number;
  dueDay: string;
  /** Weekdays to study on, as in Date.getDay(): 0 is Sunday. */
  studyDays: number[];
  /** How much to do each week, on any day. When it is null, it is planned per day. */
  weekTarget: number | null;
  /** The last day something was logged, and how much was logged on it. */
  logDay: string | null;
  logAmount: number;
  /** How much was logged in the week of `logDay`. Weeks start on Monday. */
  weekAmount: number;
}

export type TrackInput = Pick<
  Track,
  'name' | 'unit' | 'total' | 'done' | 'dueDay' | 'studyDays' | 'weekTarget'
>;

export interface Project {
  id: string;
  name: string;
  /** The next step, or empty when it isn't decided. */
  next: string;
  last: string;
  /** Links are empty or start with https:// */
  repoUrl: string;
  notionUrl: string;
  updatedAt: number;
}

export type ProjectInput = Omit<Project, 'id' | 'updatedAt'>;

/** A turn starts every month on this day, or on the last one of a shorter month. */
export interface Monthly {
  day: number;
  /** The day it became monthly: turns that started before don't count. */
  from: string;
}

/** A habit that comes back on its weekdays or every month. It never blocks sites. */
export interface Routine {
  id: string;
  name: string;
  /** HH:MM, or empty for any time of the day. */
  time: string;
  /** As in Date.getDay(): 0 is Sunday. */
  days: number[];
  /** When set, it comes back every month and `days` isn't used. */
  monthly: Monthly | null;
  doneDays: string[];
}

export type RoutineInput = Pick<Routine, 'name' | 'time' | 'days' | 'monthly'>;

export interface ListItem {
  id: string;
  text: string;
  done: boolean;
}

/** For shopping, food and so on. It never blocks sites. */
export interface List {
  id: string;
  name: string;
  items: ListItem[];
}

/** Something for a whole year, moved forward by what it links to. */
export interface Goal {
  id: string;
  name: string;
  year: number;
  /** The next step, or empty when it isn't decided. */
  next: string;
  done: boolean;
  /** These can hold ids of things that were deleted since. */
  projectIds: string[];
  trackIds: string[];
  routineIds: string[];
}

export type GoalInput = Omit<Goal, 'id' | 'done'>;

/** Something written down in a hurry, to be sorted later. */
export interface InboxItem {
  id: string;
  text: string;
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
  /** Started in the desktop wizard. Listed sites are blocked until then. */
  focusUntil: number | null;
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
  focusUntil: number | null;
}

export type Decision =
  { action: 'allow' } | { action: 'block'; siteId: string };

export interface TaskMove {
  id: string;
  day: string;
  order: number;
}

/** The website asks; the wizard on the computer writes all the others. */
export type RemoteStatus =
  'idle' | 'asked' | 'opening' | 'opened' | 'noApps' | 'failed';

export interface Remote {
  /** Of the computer. */
  name: string;
  /** The last project asked for, or empty. */
  projectId: string;
  status: RemoteStatus;
}
