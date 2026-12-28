import { Hour, peak } from '../../services/metrics/metrics';
import { plural } from './plural';
import { usePick } from './usePick';
import forms from '../../common/css/forms.module.scss';
import style from './Metrics.module.scss';

const clock = (hour: number) => `${String(hour).padStart(2, '0')}:00`;

function peakText(all: Hour[]): string {
    const finish = peak(all, 'finished');
    const giveIn = peak(all, 'gaveIn');
    if (finish !== null && giveIn !== null) {
        return finish === giveIn
            ? `You finish most and give in most at the same hour, ${clock(finish)}.`
            : `You finish most at ${clock(finish)}, and give in most at ${clock(giveIn)}.`;
    }
    if (finish !== null) return `You finish most at ${clock(finish)}.`;
    if (giveIn !== null) return `You give in most at ${clock(giveIn)}.`;
    return 'With a few more days, your best hour shows up here.';
}

export function DayHours({ all }: { all: Hour[] }) {
    const { picked, setPicked, text, slider } = usePick(24, hour => {
        const { finished, gaveIn } = all[hour];
        return `${clock(hour)}: ${plural(finished, 'task')} finished, gave in ${plural(gaveIn, 'time')}`;
    });
    const most = (kind: keyof Hour) => Math.max(...all.map(hour => hour[kind]));
    // One scale for both, so that they can be compared
    const up = most('finished');
    const down = most('gaveIn');
    const total = up + down;

    return (
        <section className={forms.panel}>
            <h2>Your day, hour by hour</h2>
            {total === 0 ? (
                <p>Finish a task, and the hour you did it shows up here.</p>
            ) : (
                <>
                    <p>{peakText(all)}</p>
                    <ul className={style.legend}>
                        <li className={style.finished}>Tasks finished</li>
                        <li className={style.gaveIn}>Gave in to a site</li>
                    </ul>
                    <div
                        {...slider}
                        aria-label='Your day, hour by hour'
                        className={style.hours}
                        style={{
                            gridTemplateRows: `minmax(0, ${up}fr) 2px minmax(0, ${down}fr) auto`,
                        }}
                        onPointerLeave={() => setPicked(null)}
                    >
                        {all.map(({ finished, gaveIn }, hour) => (
                            <div
                                key={hour}
                                className={`${style.hour} ${hour === picked ? style.pickedHour : ''}`}
                                onPointerEnter={() => setPicked(hour)}
                                onClick={() => setPicked(hour)}
                            >
                                <i
                                    className={style.finished}
                                    style={{ height: `${(100 * finished) / (up || 1)}%` }}
                                />
                                <hr />
                                <i
                                    className={style.gaveIn}
                                    style={{ height: `${(100 * gaveIn) / (down || 1)}%` }}
                                />
                                <span>{hour % 3 === 0 ? hour : ''}</span>
                            </div>
                        ))}
                    </div>
                    <p className={style.picked}>
                        {text ?? 'Everything since you started, by the hour it was ticked'}
                    </p>
                </>
            )}
        </section>
    );
}
