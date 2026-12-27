import { toDayKey } from '@afk/shared/dates';
import type { Snapshot } from '@afk/shared';
import { Option } from '@src/components/Card/Option';
import { Timer } from '../Timer/Timer';
import { askWorker, openWebApp } from '../worker';
import { MusicSwitch } from './MusicSwitch';
import style from './Home.module.scss';

interface Props {
  email: string | null;
  snapshot: Snapshot | null;
  /** Milliseconds. Zero or less when there is no focus time. */
  focusLeft: number;
}

export function Home({ email, snapshot, focusLeft }: Props) {
  const isToday = snapshot?.day === toDayKey(new Date());

  const renderStatus = () => {
    if (focusLeft > 0)
      return <Timer title="Focus" millisecondsLeft={focusLeft} />;
    return isToday ? <Progress snapshot={snapshot} /> : <p>Fetching...</p>;
  };

  return (
    <main className={style.home}>
      {renderStatus()}
      {import.meta.env.VITE_YOUTUBE_API_KEY && <MusicSwitch />}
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

function Progress({
  snapshot: { tasksTotal, tasksDone },
}: {
  snapshot: Snapshot;
}) {
  if (tasksDone === tasksTotal) {
    return (
      <>
        <h2>Go</h2>
        <h2>Procrastinate!</h2>
      </>
    );
  }

  const percentage = `${Math.round((tasksDone / tasksTotal) * 100)}%`;
  return (
    <>
      <h2>Daily Tasks</h2>
      <p>{`Finished: ${tasksDone}`}</p>
      <p>{`Unfinished: ${tasksTotal - tasksDone}`}</p>
      <div className={style.progressBar}>
        <div className={style.progress} style={{ width: percentage }} />
      </div>
      <p>{percentage}</p>
    </>
  );
}
