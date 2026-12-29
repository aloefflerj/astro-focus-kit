import { nameOfSwamper, Swamper } from '@afk/shared/team';
import moment from 'moment';
import { Link } from 'react-router-dom';
import { JournalWeek } from '../../services/journal/week';
import { plural } from '../Metrics/plural';
import { portraits } from '../Team/portraits';
import { Block } from './Block';
import style from './Journal.module.scss';

const gaveIn = (times: number) =>
    `Gave in ${times === 1 ? 'once' : `${times} times`}`;

interface Props {
    week: JournalWeek;
    /** The partner, who reports. */
    reporter?: Swamper;
}

export function YourWeek({ week, reporter }: Props) {
    const { headline, note, finished, open, lessons, routines, reasons } = week;

    return (
        <>
            <div className={style.lead}>
                {reporter && (
                    <img src={portraits[reporter]} alt={nameOfSwamper(reporter)} />
                )}
                <div>
                    <h2>{headline}</h2>
                    {note && <p>{note}</p>}
                </div>
            </div>
            <div className={style.columns}>
                {finished.length > 0 && (
                    <Block title='Finished'>
                        <dl>
                            {finished.map(({ day, tasks, more, events }) => (
                                <div key={day}>
                                    <dt>{moment(day).format('ddd D')}</dt>
                                    {tasks.map(({ id, title }) => (
                                        <dd key={id}>{title}</dd>
                                    ))}
                                    {more > 0 && <dd>and {more} more</dd>}
                                    {events > 0 && (
                                        <dd>{plural(events, 'calendar event')}</dd>
                                    )}
                                </div>
                            ))}
                        </dl>
                    </Block>
                )}
                {open.length > 0 && (
                    <Block title='Still open'>
                        <ul>
                            {open.map(({ id, title }) => (
                                <li key={id}>{title}</li>
                            ))}
                        </ul>
                    </Block>
                )}
                {lessons.length > 0 && (
                    <Block title='Learned'>
                        <ul>
                            {lessons.map(({ id, title }) => (
                                <li key={id}>
                                    <Link to={`/study/${id}`}>{title}</Link>
                                </li>
                            ))}
                        </ul>
                    </Block>
                )}
                {routines !== null && (
                    <Block title='Routines'>
                        <p>{routines}% kept</p>
                    </Block>
                )}
                {reasons.length > 0 && (
                    <Block title={gaveIn(reasons.length)}>
                        <ul>
                            {reasons.map(({ id, content, site }) => (
                                <li key={id}>
                                    “{content}” <small>{site}</small>
                                </li>
                            ))}
                        </ul>
                    </Block>
                )}
            </div>
        </>
    );
}
