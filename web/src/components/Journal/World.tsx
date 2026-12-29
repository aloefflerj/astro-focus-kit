import type { Column, NewsItem } from '@afk/shared/news';
import { useQuery } from '@tanstack/react-query';
import moment from 'moment';
import { useState } from 'react';
import { getNews } from '../../services/news/newsApi';
import { TellClaude } from '../Study/TellClaude';
import { Block } from './Block';
import style from './Journal.module.scss';

const TITLES: [Column, string][] = [
    ['ai', 'AI'],
    ['tech', 'Tech'],
    ['security', 'Security'],
    ['people', 'People'],
];

/** The title comes from someone else: it must stay a title inside the quotes. */
const toStudy = ({ title, url }: NewsItem) =>
    `Help me study this in Astro: "${title.replace(/["“”]/g, '')}" (${url})`;

function Headline({ item }: { item: NewsItem }) {
    const [studying, setStudying] = useState(false);
    const { title, url, source, at } = item;

    return (
        <li>
            <a href={url} target='_blank' rel='noreferrer'>
                {title}
            </a>
            <small>{`${source} · ${moment(at).fromNow()}`}</small>
            <button
                aria-expanded={studying}
                aria-label={`Study this: ${title}`}
                onClick={() => setStudying(!studying)}
            >
                Study this
            </button>
            {studying && <TellClaude say={toStudy(item)} />}
        </li>
    );
}

/** An extra: whatever happens here, the week above is complete. */
export function World() {
    const { data, isLoading } = useQuery(['news'], getNews, {
        refetchOnWindowFocus: false,
        staleTime: 10 * 60_000,
    });
    const columns = data
        ? TITLES.filter(([column]) => data.columns[column].length > 0)
        : [];

    return (
        <section aria-labelledby='world' className={style.world}>
            <header>
                <h2 id='world'>The world</h2>
                {data && <small>read at {moment(data.readAt).format('HH:mm')}</small>}
            </header>
            {isLoading && <p>Reading the news…</p>}
            {!isLoading && !data && (
                <p>The news could not be loaded. Come back later.</p>
            )}
            {data && columns.length === 0 && <p>Nothing new these days.</p>}
            <div className={style.columns}>
                {columns.map(([column, title]) => (
                    <Block key={column} title={title}>
                        <ul className={column === 'people' ? style.posts : undefined}>
                            {data!.columns[column].map(item => (
                                <Headline key={item.url} item={item} />
                            ))}
                        </ul>
                    </Block>
                ))}
            </div>
        </section>
    );
}
