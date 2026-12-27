import { useEffect, useState } from 'react';
import { Home } from './Home/Home';
import { Login } from './Login/Login';
import { Timer } from './Timer/Timer';
import { useExtensionState } from './useExtensionState';
import { askWorker } from './worker';
import style from './Popup.module.scss';

const Popup = () => {
  const state = useExtensionState();
  const [now, setNow] = useState(Date.now);

  useEffect(() => void askWorker({ type: 'refresh' }), []);

  const until = state?.snapshot?.procrastinatingUntil ?? 0;
  const procrastinating = until > now;
  const focusLeft = (state?.snapshot?.focusUntil ?? 0) - now;
  const counting = procrastinating || focusLeft > 0;

  useEffect(() => {
    if (!counting) return;
    setNow(Date.now());
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [counting]);

  if (!state) return null;

  const renderPage = () => {
    if (!state.uid) return <Login />;
    if (procrastinating)
      return <Timer title="Procrastination" millisecondsLeft={until - now} />;
    return (
      <Home
        email={state.email}
        snapshot={state.snapshot}
        focusLeft={focusLeft}
      />
    );
  };

  return <div className={style.popup}>{renderPage()}</div>;
};

export default Popup;
