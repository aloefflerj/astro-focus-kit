import type { News } from '@afk/shared/news';
import { callServer, hasServer } from '../callServer';

/** Null when nothing could be read, or this deployment has no server. */
export async function getNews(): Promise<News | null> {
    if (!hasServer()) return null;
    const news = await callServer<News>('GET', 'news');
    return news.readAt === null ? null : news;
}
