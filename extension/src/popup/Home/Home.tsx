import { toDayKey } from '@afk/shared/dates';
import type { Snapshot } from '@afk/shared';
import { Option } from '@src/components/Card/Option';
import { askWorker, openWebApp } from '../worker';
import style from './Home.module.scss';

interface Props {
  email: string | null;
  snapshot: Snapshot | null;
}

export function Home({ email, snapshot }: Props) {
  if (!snapshot || snapshot.day !== toDayKey(new Date()))
    return <p>Fetching...</p>;

  const { tasksTotal, tasksDone } = snapshot;
  const percentage = `${Math.round((tasksDone / tasksTotal) * 100)}%`;

  return (
    <main className={style.home}>
      {tasksDone === tasksTotal ? (
        <>
          <h2>Go</h2>
          <h2>Procrastinate!</h2>
        </>
      ) : (
        <>
          <h2>Daily Tasks</h2>
          <p>{`Finished: ${tasksDone}`}</p>
          <p>{`Unfinished: ${tasksTotal - tasksDone}`}</p>
          <div className={style.progressBar}>
            <div className={style.progress} style={{ width: percentage }} />
          </div>
          <p>{percentage}</p>
        </>
      )}
      <button onClick={() => openWebApp('/tasks')}>
        <Option type="small" title="TASKS" />
      </button>
      <button onClick={() => askWorker({ type: 'sign-out' })}>
        <Option type="small" title="LOGOUT" />
      </button>
      <small className={style.account}>{email}</small>
    </main>
  );
}
