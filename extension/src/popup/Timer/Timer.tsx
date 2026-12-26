import style from './Timer.module.scss';

function formatTime(milliseconds: number): string {
  const seconds = Math.ceil(milliseconds / 1000);
  return [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');
}

export function Timer({ millisecondsLeft }: { millisecondsLeft: number }) {
  return (
    <div className={style.timer}>
      <h2>Procrastination</h2>
      <h2>Timer</h2>
      <p>{formatTime(millisecondsLeft)}</p>
    </div>
  );
}
