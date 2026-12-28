import type { Lesson } from '@afk/shared/study';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { queryClient } from '../../common/utils/queryClient';
import { StudyToday } from './StudyToday';

const mocks = vi.hoisted(() => ({
    listTodoLessons: vi.fn(),
    listLessons: vi.fn(),
    listSubjects: vi.fn(),
    getStudyProfile: vi.fn(),
}));
vi.mock('../../config/firebase', () => ({ auth: {}, db: 'db' }));
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ uid: 'u1' }) }));
vi.mock('@afk/shared/study', async importOriginal => ({
    ...(await importOriginal<object>()),
    ...mocks,
}));

const lesson = (id: string, openDay: string): Lesson => ({
    id,
    subjectId: 's1',
    kind: 'review',
    title: `Review ${id}`,
    minutes: 3,
    step: null,
    status: 'todo',
    openDay,
    doneDay: null,
    createdAt: 0,
});
const show = () =>
    render(
        <QueryClientProvider client={queryClient}>
            <MemoryRouter>
                <StudyToday />
            </MemoryRouter>
        </QueryClientProvider>
    );

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 28, 9) });
    queryClient.clear();
    queryClient.setDefaultOptions({ queries: { retry: false } });
});
afterEach(() => {
    vi.useRealTimers();
});

it('shows what can be studied today, reading nothing else', async () => {
    mocks.listTodoLessons.mockResolvedValue([
        lesson('today', '2026-12-28'),
        lesson('tomorrow', '2026-12-29'),
    ]);
    show();
    const link = await screen.findByRole('link', { name: /Review today/ });
    expect(link.getAttribute('href')).toBe('/study/today');
    expect(screen.queryByText('Review tomorrow')).toBeNull();
    for (const other of [
        mocks.listLessons,
        mocks.listSubjects,
        mocks.getStudyProfile,
    ])
        expect(other).not.toHaveBeenCalled();
});

it.each([
    ['nothing to do', () => mocks.listTodoLessons.mockResolvedValue([])],
    [
        'only something for another day',
        () =>
            mocks.listTodoLessons.mockResolvedValue([
                lesson('tomorrow', '2026-12-29'),
            ]),
    ],
    [
        'an error',
        () => mocks.listTodoLessons.mockRejectedValue(new Error('offline')),
    ],
])('takes no room with %s', async (_, prepare) => {
    prepare();
    const { container } = show();
    expect(container.innerHTML).toBe('');
    await waitFor(() =>
        expect(
            queryClient.getQueryState(['study', 'todo'])?.fetchStatus
        ).toBe('idle')
    );
    expect(container.innerHTML).toBe('');
});
