export interface Page {
    title: string;
    to: string;
}

/** For every day, so always visible. */
export const DAILY: Page[] = [
    { title: 'TODAY', to: '/today' },
    { title: 'INBOX', to: '/inbox' },
    { title: 'WEEK', to: '/tasks' },
];

export const GROUPS: { name: string; pages: Page[] }[] = [
    {
        name: 'Plan',
        pages: [
            { title: 'Projects', to: '/projects' },
            { title: 'Goals', to: '/goals' },
            { title: 'Lists', to: '/lists' },
        ],
    },
    {
        name: 'Grow',
        pages: [
            { title: 'Study', to: '/study' },
            { title: 'Routines', to: '/routines' },
            { title: 'Tracks', to: '/tracks' },
        ],
    },
    {
        name: 'Look back',
        pages: [
            { title: 'Journal', to: '/journal' },
            { title: 'Metrics', to: '/metrics' },
        ],
    },
    {
        name: 'Fun',
        pages: [
            { title: 'Team', to: '/team' },
            { title: 'World', to: '/world' },
        ],
    },
];

/** Also for what is inside a page, such as a lesson in Study. */
export const groupAt = (pathname: string): string | null =>
    GROUPS.find(({ pages }) =>
        pages.some(({ to }) => `${pathname}/`.startsWith(`${to}/`))
    )?.name ?? null;
