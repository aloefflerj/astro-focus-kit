import { plural } from './plural';
import forms from '../../common/css/forms.module.scss';
import style from './Metrics.module.scss';

export function TopSites({ sites }: { sites: { site: string; times: number }[] }) {
    return (
        <section className={forms.panel}>
            <h2>What pulls you away</h2>
            {sites.length === 0 ? (
                <p>You haven&apos;t given in to any site. Keep it up!</p>
            ) : (
                <ul className={style.rows}>
                    {sites.map(({ site, times }) => (
                        <li key={site}>
                            <span>{site}</span>
                            <span>{plural(times, 'time')}</span>
                            <i
                                className={`${style.siteBar} ${style.gaveIn}`}
                                style={{ width: `${(100 * times) / sites[0].times}%` }}
                            />
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
