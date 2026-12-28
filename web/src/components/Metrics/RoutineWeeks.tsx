import moment from 'moment';
import { Link } from 'react-router-dom';
import { RoutineWeeks as Weeks } from '../../services/metrics/metrics';
import forms from '../../common/css/forms.module.scss';
import style from './Metrics.module.scss';

export function RoutineWeeks({ routines }: { routines: Weeks[] }) {
    return (
        <section className={forms.panel}>
            <h2>Routines, last 4 weeks</h2>
            {routines.length === 0 ? (
                <p>
                    No routines yet. <Link to='/routines'>Add your first one</Link>
                </p>
            ) : (
                <>
                    <ul className={style.legend}>
                        <li className={style.kept}>Kept</li>
                        <li className={style.missed}>Missed</li>
                    </ul>
                    <ul className={style.rows}>
                        {routines.map(({ id, name, days, percentage }) => (
                            <li key={id}>
                                <span>{name}</span>
                                <span>
                                    {percentage === null ? 'Not yet' : `${percentage}%`}
                                </span>
                                <div className={style.squares} aria-hidden>
                                    {days.map(({ day, kept }) => (
                                        <i
                                            key={day}
                                            title={
                                                kept === null
                                                    ? undefined
                                                    : `${moment(day).format('ddd, D MMM')}: ${kept ? 'kept' : 'missed'}`
                                            }
                                            className={
                                                kept === null
                                                    ? ''
                                                    : kept
                                                      ? style.kept
                                                      : style.missed
                                            }
                                        />
                                    ))}
                                </div>
                            </li>
                        ))}
                    </ul>
                </>
            )}
        </section>
    );
}
