import { faCheck } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card } from '../../components/Card/Card';
import { MiniCard } from '../../components/Card/MiniCard';
import { useKeyDown } from '../../hooks/useKeyDown';
import { useTimersApi } from '../../services/timers/useTimersApi';
import { Option } from '../Sidebar/Option';
import { Settings } from './Settings';

import style from './Settings.module.scss';

export function SettingsTimer() {
    const navigate = useNavigate();
    const basePath = '/settings';
    const [loading, setLoading] = useState(false);
    const [successfullUpdate, setSuccessfullUpdate] = useState('');
    const [minutes, setMinutes] = useState(0);
    const { getMinutes, updateMinutes } = useTimersApi();
    const { handleOnEnter } = useKeyDown();

    const handleTimerInput = (e: React.ChangeEvent<HTMLInputElement>) => {
        setMinutes(e.target.valueAsNumber);
    };

    useEffect(() => {
        setLoading(true);
        getMinutes()
            .then(setMinutes)
            .catch(() => alert('Could not load the timer. Refresh the page.'))
            .finally(() => setLoading(false));
    }, []);

    const updateProcrastinationTimer = async () => {
        if (!Number.isInteger(minutes) || minutes < 1 || minutes > 59) {
            alert('Choose a whole number of minutes from 1 to 59');
            return;
        }

        setLoading(true);
        try {
            await updateMinutes(minutes);
            updateMessage();
        } catch {
            alert('Could not save. Try again.');
        } finally {
            setLoading(false);
        }
    };

    const updateMessage = () => {
        setSuccessfullUpdate('Successfully updated time');
        setTimeout(() => {
            setSuccessfullUpdate('');
        }, 3000);
    };

    return (
        <div className={loading ? 'loading' : ''}>
            <h1>Settings » Procrastination Timer</h1>
            <Settings>
                <button
                    className={style.goBackButton}
                    onClick={() => navigate(basePath)}
                >
                    <Option title='«' />
                </button>
                <div className={style.header}>
                    <div>
                        <Card type='default'>
                            Procrastination session timer
                        </Card>
                    </div>
                </div>
                <div className={style.timersContent}>
                    <div className={style.timersList}>
                        <div className={style.timersWrapper}>
                            <div className={style.timerInputWrapper}>
                                <label htmlFor='procrastinationTimer'>
                                    How many minutes do you want your
                                    procrastination timer to be?
                                </label>
                                <input
                                    name='procrastinationTimer'
                                    type='number'
                                    className='input'
                                    placeholder='how many minutes?'
                                    value={Number.isNaN(minutes) ? '' : minutes}
                                    onChange={handleTimerInput}
                                    max={59}
                                    min={1}
                                    onKeyDown={e =>
                                        handleOnEnter(e, updateProcrastinationTimer)
                                    }
                                />
                            </div>
                            <div
                                onClick={updateProcrastinationTimer}
                            >
                                <MiniCard type='button' active={false}>
                                    <FontAwesomeIcon icon={faCheck} />
                                </MiniCard>
                            </div>
                        </div>
                    </div>
                    {successfullUpdate ? <p>Successfuly updated!</p> : null}
                </div>
            </Settings>
        </div>
    );
}
