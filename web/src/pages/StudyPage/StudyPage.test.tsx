import type { Lesson, StudyProfile, Subject } from '@afk/shared/study';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { queryClient } from '../../common/utils/queryClient';
import { StudyPage } from './StudyPage';

const mocks = vi.hoisted(() => ({
    getStudyProfile: vi.fn(),
    saveStudyProfile: vi.fn(),
    listSubjects: vi.fn(),
    createSubject: vi.fn(),
    updateSubject: vi.fn(),
    deleteSubject: vi.fn(),
    listLessons: vi.fn(),
}));

vi.mock('../../config/firebase', () => ({ auth: {}, db: 'db' }));
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ uid: 'u1' }) }));
vi.mock('../../hooks/usePageLayout', () => ({
    usePageLayout: () => ({ setLayout: () => undefined }),
}));
vi.mock('../../elements/Sidebar/Sidebar', () => ({ Sidebar: () => null }));
vi.mock('@afk/shared/study', async importOriginal => ({
    ...(await importOriginal<object>()),
    ...mocks,
}));

const TODAY = '2026-12-28';
const profile: StudyProfile = {
    role: 'My first role leading a team',
    expectations: '',
    gaps: 'Estimating',
    weekMinutes: 120,
    language: 'English',
};
const subject = (change: Partial<Subject> = {}): Subject => ({
    id: 's1',
    name: 'Testing',
    why: 'To sleep well',
    status: 'learning',
    plan: ['First', 'Second', 'Third'],
    createdAt: 0,
    ...change,
});
const lesson = (change: Partial<Lesson> = {}): Lesson => ({
    id: 'l1',
    subjectId: 's1',
    kind: 'lesson',
    title: 'First',
    minutes: 10,
    step: 0,
    status: 'todo',
    openDay: TODAY,
    doneDay: null,
    createdAt: 0,
    ...change,
});
const done = { status: 'done', doneDay: TODAY } as const;

const show = (subjects: Subject[] = [], lessons: Lesson[] = []) => {
    mocks.listSubjects.mockResolvedValue(subjects);
    mocks.listLessons.mockResolvedValue(lessons);
    render(
        <QueryClientProvider client={queryClient}>
            <MemoryRouter>
                <StudyPage />
            </MemoryRouter>
        </QueryClientProvider>
    );
};
const click = (name: string) =>
    fireEvent.click(screen.getByRole('button', { name }));
const type = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 28, 9) });
    vi.stubGlobal('alert', vi.fn());
    vi.stubGlobal('confirm', vi.fn(() => true));
    queryClient.clear();
    mocks.getStudyProfile.mockResolvedValue(profile);
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

it('starts with the profile', async () => {
    mocks.getStudyProfile.mockResolvedValue(null);
    mocks.saveStudyProfile.mockResolvedValue(undefined);
    show();
    await screen.findByText('Help me set up Study in Astro');
    expect(screen.queryByText('Subjects')).toBeNull();
    type('What are you studying for?', ' Leading a team ');
    type('Minutes per week', '90');
    type('Language of the lessons', 'English');
    click('Save');
    await waitFor(() =>
        expect(mocks.saveStudyProfile).toHaveBeenCalledWith('db', 'u1', {
            role: 'Leading a team',
            expectations: '',
            gaps: '',
            weekMinutes: 90,
            language: 'English',
        })
    );
});

it('keeps what was typed when saving the profile fails', async () => {
    mocks.saveStudyProfile.mockRejectedValue(new Error('offline'));
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit profile' }));
    type('What feels weak?', 'Speaking up');
    click('Save');
    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(screen.getByLabelText('What feels weak?')).toHaveProperty(
        'value',
        'Speaking up'
    );
});

it('refuses minutes that make no sense', async () => {
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit profile' }));
    for (const wrong of ['', '9', '3001', '1.5', 'x']) {
        type('Minutes per week', wrong);
        expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty(
            'disabled',
            true
        );
    }
});

it('shows what can be done now, and what waits for Claude', async () => {
    show(
        [subject()],
        [
            lesson({ id: 'l1', title: 'What to test' }),
            lesson({
                id: 'l2',
                kind: 'review',
                step: null,
                title: 'Review: Another day',
                openDay: '2027-01-04',
            }),
            lesson({ id: 'l3', title: 'Already answered', status: 'waiting' }),
        ]
    );
    await screen.findByText(/My first role leading a team · 120 min per week/);
    const now = within(
        (await screen.findByText('To do now')).closest('section')!
    );
    expect(now.getAllByRole('link').map(one => one.getAttribute('href'))).toEqual(
        ['/study/l1']
    );
    expect(now.getByRole('link').textContent).toContain('What to test');
    const waiting = within(
        screen.getByText('Waiting for Claude').closest('section')!
    );
    expect(waiting.getByRole('link').getAttribute('href')).toBe('/study/l3');
    waiting.getByText('Check my answers in Astro');
});

it.each([
    ['1 of 3 lessons', subject(), [lesson(done)]],
    ['Starting check to do', subject({ status: 'new', plan: [] }), []],
    ['Known', subject({ status: 'known', plan: [] }), []],
    ['Done', subject({ status: 'done' }), []],
])('says how a subject is going: %s', async (text, one, lessons) => {
    show([one], lessons);
    await screen.findByText(text);
});

it.each([
    [
        'Write my starting check for "Testing"',
        subject({ status: 'new', plan: [] }),
        [],
    ],
    ['Plan my lessons for "Testing"', subject({ plan: [] }), []],
    ['Write my next lesson for "Testing"', subject(), [lesson(done)]],
    [null, subject(), [lesson()]],
    [null, subject(), [lesson({ status: 'waiting' })]],
    [null, subject({ status: 'known', plan: [] }), []],
])('says what to tell Claude: %s', async (say, one, lessons) => {
    show([one], lessons);
    const card = within(
        (await screen.findByRole('heading', { name: 'Testing' })).closest(
            'section'
        )!
    );
    if (say) card.getByText(say);
    else expect(card.queryByRole('button', { name: /^Copy/ })).toBeNull();
});

it('copies what to tell Claude', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    show([subject({ plan: [] })]);
    fireEvent.click(await screen.findByRole('button', { name: /^Copy/ }));
    await screen.findByText('Copied');
    expect(writeText).toHaveBeenCalledWith('Plan my lessons for "Testing"');
});

it('leads to the lessons that are written', async () => {
    show([subject()], [lesson(done)]);
    const link = await screen.findByRole('link', { name: 'First' });
    expect(link.getAttribute('href')).toBe('/study/l1');
    screen.getByText('Second');
    expect(screen.queryByRole('link', { name: 'Second' })).toBeNull();
});

it('adds, renames and deletes a subject', async () => {
    mocks.createSubject.mockResolvedValue('s2');
    mocks.updateSubject.mockResolvedValue(undefined);
    mocks.deleteSubject.mockResolvedValue(undefined);
    show([subject()]);
    await screen.findByRole('heading', { name: 'Testing' });
    type('Subject', ' Security ');
    click('Add');
    await waitFor(() =>
        expect(mocks.createSubject).toHaveBeenCalledWith(
            'db',
            'u1',
            { name: 'Security', why: '' },
            new Date(2026, 11, 28, 9)
        )
    );

    click('Edit Testing');
    fireEvent.change(screen.getByDisplayValue('Testing'), {
        target: { value: 'Tests' },
    });
    click('Save');
    await waitFor(() =>
        expect(mocks.updateSubject).toHaveBeenCalledWith('db', 'u1', 's1', {
            name: 'Tests',
            why: 'To sleep well',
        })
    );

    vi.mocked(confirm).mockReturnValueOnce(false);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Testing' }));
    expect(confirm).toHaveBeenCalledWith('Delete "Testing" and its lessons?');
    expect(mocks.deleteSubject).not.toHaveBeenCalled();
    click('Delete Testing');
    await waitFor(() =>
        expect(mocks.deleteSubject).toHaveBeenCalledWith('db', 'u1', 's1')
    );
});

it('says when Study could not be loaded', async () => {
    mocks.getStudyProfile.mockRejectedValue(new Error('offline'));
    queryClient.setDefaultOptions({
        ...queryClient.getDefaultOptions(),
        queries: { retry: false },
    });
    show();
    await screen.findByText(/Could not load Study/);
    expect(screen.queryByText('Help me set up Study in Astro')).toBeNull();
});

it('says when a review comes back', async () => {
    const review = { kind: 'review', step: null } as const;
    show(
        [subject()],
        [
            lesson(done),
            lesson({ ...review, id: 'r1', openDay: '2027-01-04' }),
            lesson({ ...review, ...done, id: 'r2', openDay: '2027-01-05' }),
        ]
    );
    await screen.findByText('Next review on 4 January');
});

it('leads to a finished check and review', async () => {
    const other = { step: null, ...done } as const;
    show(
        [subject()],
        [
            lesson({ ...other, id: 'c1', kind: 'check', title: 'Starting check' }),
            lesson({ ...other, id: 'r1', kind: 'review', title: 'Review: First' }),
        ]
    );
    const link = await screen.findByRole('link', { name: 'Starting check' });
    expect(link.getAttribute('href')).toBe('/study/c1');
    screen.getByRole('link', { name: 'Review: First' });
});

it('keeps a new subject on the page when nothing can be reached', async () => {
    queryClient.setDefaultOptions({
        ...queryClient.getDefaultOptions(),
        queries: { retry: false },
    });
    show([subject()]);
    await screen.findByRole('heading', { name: 'Testing' });
    const offline = new Error('offline');
    mocks.createSubject.mockRejectedValue(offline);
    mocks.listSubjects.mockRejectedValue(offline);
    mocks.listLessons.mockRejectedValue(offline);
    type('Subject', 'Security');
    click('Add');
    await waitFor(() => expect(mocks.listSubjects).toHaveBeenCalledTimes(2));
    await new Promise(done => setTimeout(done, 50));
    screen.getByDisplayValue('Security');
    screen.getByRole('heading', { name: 'Testing' });
});
