import { nameOfSwamper } from '@afk/shared/team';
import { useEffect, useSyncExternalStore } from 'react';
import { xpNews } from '../../services/team/reward';
import { portraits } from './portraits';
import style from './Team.module.scss';

/** Says what the partner just gained, and goes away by itself. */
export function XpNews() {
    const news = useSyncExternalStore(xpNews.subscribe, xpNews.get);

    useEffect(() => {
        if (!news) return;
        const timer = setTimeout(xpNews.clear, news.grew ? 8000 : 4000);
        return () => clearTimeout(timer);
    }, [news]);

    const name = news && nameOfSwamper(news.swamper);
    return (
        <div role='status' className={style.newsPlace}>
            {news && (
                <button
                    className={`${style.news} ${news.grew ? style.grew : ''}`}
                    title='Close'
                    onClick={xpNews.clear}
                >
                    <img src={portraits[news.swamper]} alt='' />
                    <span>
                        {news.amount > 0
                            ? `${name} gained ${news.amount} XP!`
                            : `${name} gave back ${-news.amount} XP.`}
                        {news.grew && (
                            <strong>
                                {name} grew to level {news.level}!
                            </strong>
                        )}
                    </span>
                </button>
            )}
        </div>
    );
}
