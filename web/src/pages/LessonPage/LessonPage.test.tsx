import { Lesson, Sheet, StudyError } from '@afk/shared/study';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { queryClient } from '../../common/utils/queryClient';
import { LessonPage } from './LessonPage';

const mocks = vi.hoisted(() => ({ getLesson: vi.fn(), saveAnswers: vi.fn() }));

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

const lesson: Lesson = {
    id: 'l1',
    subjectId: 's1',
    kind: 'lesson',
    title: 'What to test first',
    minutes: 10,
    step: 0,
    status: 'todo',
    openDay: '2026-12-28',
    doneDay: null,
    createdAt: 0,
};
const sheet: Sheet = {
    reading: '## Risk\n\nBegin with what would **hurt** the most.',
    sources: [{ title: 'A book', url: 'https://a.example/book' }],
    questions: [
        { ask: 'Why begin there?', code: false },
        { ask: 'Write one test', code: true },
    ],
    answers: ['', ''],
    answeredAt: null,
    feedback: null,
};

const show = async (
    changes: { lesson?: Partial<Lesson>; sheet?: Partial<Sheet> } = {}
) => {
    mocks.getLesson.mockResolvedValue({
        lesson: { ...lesson, ...changes.lesson },
        sheet: { ...sheet, ...changes.sheet },
    });
    render(
        <QueryClientProvider client={queryClient}>
            <MemoryRouter initialEntries={['/study/l1']}>
                <Routes>
                    <Route path='/study/:lessonId' element={<LessonPage />} />
                </Routes>
            </MemoryRouter>
        </QueryClientProvider>
    );
    await screen.findByRole('heading', { name: 'What to test first' });
};
const box = (label: string) =>
    screen.getByLabelText<HTMLTextAreaElement>(label);
const type = (label: string, value: string) =>
    fireEvent.change(box(label), { target: { value } });
const button = (name: string) =>
    screen.getByRole<HTMLButtonElement>('button', { name });

beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal('alert', vi.fn());
    localStorage.clear();
    queryClient.clear();
    mocks.saveAnswers.mockResolvedValue(undefined);
});
afterEach(() => {
    vi.unstubAllGlobals();
});

it('shows the reading, its sources and the questions', async () => {
    await show();
    screen.getByRole('heading', { name: 'Risk' });
    expect(screen.getByText('hurt').tagName).toBe('STRONG');
    const source = screen.getByRole('link', { name: 'A book' });
    expect(source.getAttribute('href')).toBe('https://a.example/book');
    expect(source.getAttribute('target')).toBe('_blank');
    expect(box('Why begin there?').className).toBe('');
    expect(box('Write one test').className).toContain('code');
    screen.getByText(/Use invented examples/);
});

it('is ready only with every answer, but can be saved before', async () => {
    await show();
    expect(button('Ready to check').disabled).toBe(true);
    type('Why begin there?', 'It costs the most');
    type('Write one test', '  \n');
    expect(button('Ready to check').disabled).toBe(true);
    mocks.getLesson.mockResolvedValue({
        lesson,
        sheet: { ...sheet, answers: ['It costs the most', '  \n'] },
    });
    fireEvent.click(button('Save'));
    await waitFor(() =>
        expect(mocks.saveAnswers).toHaveBeenCalledWith(
            'db',
            'u1',
            'l1',
            ['It costs the most', '  \n'],
            false,
            expect.any(Date)
        )
    );
    type('Write one test', '  expect(1).toBe(1)');
    fireEvent.click(button('Ready to check'));
    await waitFor(() =>
        expect(mocks.saveAnswers).toHaveBeenLastCalledWith(
            'db',
            'u1',
            'l1',
            ['It costs the most', '  expect(1).toBe(1)'],
            true,
            expect.any(Date)
        )
    );
});

it('says what to tell Claude while it waits', async () => {
    await show({
        lesson: { status: 'waiting' },
        sheet: { answers: ['A', 'B'], answeredAt: 1 },
    });
    screen.getByText('Check my answers in Astro');
    expect(box('Why begin there?').value).toBe('A');
});

it('shows the feedback, to try again', async () => {
    await show({
        sheet: {
            answers: ['A', 'B'],
            feedback: { right: 'The idea', missing: 'The **limits**', example: '' },
        },
    });
    screen.getByText('Try again');
    screen.getByRole('heading', { name: 'Right' });
    screen.getByText('The idea');
    screen.getByRole('heading', { name: 'Missing' });
    expect(screen.getByText('limits').tagName).toBe('STRONG');
    expect(screen.queryByRole('heading', { name: 'Example' })).toBeNull();
});

it('keeps a finished lesson as it is', async () => {
    localStorage.setItem('study-draft-u1-l1', JSON.stringify(['old', 'old']));
    await show({
        lesson: { status: 'done', doneDay: '2026-12-28' },
        sheet: {
            answers: ['My answer', 'My code'],
            feedback: { right: 'All of it', missing: '', example: '' },
        },
    });
    screen.getByText('My answer');
    expect(screen.getByText('My code').closest('pre')).not.toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByText('Try again')).toBeNull();
});

it('keeps what was typed when the page closes', async () => {
    await show();
    type('Why begin there?', 'Half a thought');
    cleanup();
    queryClient.clear();
    await show();
    expect(box('Why begin there?').value).toBe('Half a thought');
});

it('keeps what was typed when saving fails, and says so', async () => {
    mocks.saveAnswers.mockRejectedValue(new Error('offline'));
    await show();
    type('Why begin there?', 'A long answer');
    fireEvent.click(button('Save'));
    await screen.findByText(/Could not save/);
    expect(box('Why begin there?').value).toBe('A long answer');
    expect(localStorage.getItem('study-draft-u1-l1')).toContain('A long answer');
    expect(alert).not.toHaveBeenCalled();
});

it('forgets the draft once it is saved', async () => {
    await show();
    type('Why begin there?', 'Done');
    mocks.getLesson.mockResolvedValue({
        lesson,
        sheet: { ...sheet, answers: ['Done', ''] },
    });
    fireEvent.click(button('Save'));
    await screen.findByText('Saved');
    expect(localStorage.getItem('study-draft-u1-l1')).toBeNull();
    expect(box('Why begin there?').value).toBe('Done');
});

it('keeps what is typed while it saves', async () => {
    let finish = () => {};
    mocks.saveAnswers.mockReturnValue(
        new Promise<void>(done => (finish = done))
    );
    await show();
    type('Why begin there?', 'One');
    fireEvent.click(button('Save'));
    type('Why begin there?', 'One and two');
    mocks.getLesson.mockResolvedValue({
        lesson,
        sheet: { ...sheet, answers: ['One', ''] },
    });
    finish();
    await waitFor(() => expect(mocks.getLesson).toHaveBeenCalledTimes(2));
    expect(box('Why begin there?').value).toBe('One and two');
    expect(localStorage.getItem('study-draft-u1-l1')).toContain('One and two');
});

it('forgets the draft of a save that ends after leaving the page', async () => {
    let finish = () => {};
    mocks.saveAnswers.mockReturnValue(
        new Promise<void>(done => (finish = done))
    );
    await show();
    type('Why begin there?', 'Sent');
    type('Write one test', 'Sent too');
    fireEvent.click(button('Ready to check'));
    cleanup();
    await waitFor(() => expect(mocks.saveAnswers).toHaveBeenCalled());
    finish();
    await waitFor(() =>
        expect(localStorage.getItem('study-draft-u1-l1')).toBeNull()
    );
});

describe('when the answers changed somewhere else', () => {
    const conflict = async () => {
        await show();
        type('Why begin there?', 'From the laptop');
        cleanup();
        queryClient.clear();
        await show({
            lesson: { status: 'waiting' },
            sheet: { answers: ['From the phone', 'x'] },
        });
        screen.getByText(/changed somewhere else/);
    };

    it('shows both, and saves nothing before you choose', async () => {
        await conflict();
        expect(box('Why begin there?').value).toBe('From the laptop');
        screen.getByText('From the phone');
        type('Write one test', 'y');
        expect(button('Save').disabled).toBe(true);
        expect(button('Ready to check').disabled).toBe(true);
    });

    it('can use what is saved', async () => {
        await conflict();
        fireEvent.click(button('Use what is saved'));
        expect(box('Why begin there?').value).toBe('From the phone');
        expect(localStorage.getItem('study-draft-u1-l1')).toBeNull();
        screen.getByText('Check my answers in Astro');
    });

    it('can keep what was typed here', async () => {
        await conflict();
        fireEvent.click(button('Keep what I typed here'));
        expect(screen.queryByText(/changed somewhere else/)).toBeNull();
        expect(box('Why begin there?').value).toBe('From the laptop');
        expect(button('Save').disabled).toBe(false);
    });
});

it('shows a lesson that was finished somewhere else', async () => {
    await show();
    type('Why begin there?', 'Too late');
    mocks.saveAnswers.mockRejectedValue(
        new StudyError('This lesson is already done.')
    );
    mocks.getLesson.mockResolvedValue({
        lesson: { ...lesson, status: 'done' },
        sheet: { ...sheet, answers: ['The real one', 'x'] },
    });
    fireEvent.click(button('Save'));
    await screen.findByText('The real one');
    screen.getByText('This lesson is already done.');
});

it('says when an answer is too long, without cutting it', async () => {
    await show({ sheet: { answers: ['A', 'B'] } });
    type('Write one test', 'x'.repeat(10_001));
    expect(box('Write one test').value).toHaveLength(10_001);
    screen.getByText('10,001 of 10,000 characters');
    expect(button('Save').disabled).toBe(true);
    expect(button('Ready to check').disabled).toBe(true);
});

it('is safe to read', async () => {
    const reading = [
        '<script>alert(1)</script>',
        '<img src="x" onerror="alert(1)">',
        '![x](https://a.example/x.png)',
        '[bad](javascript:alert(1))',
        '[plain](http://a.example)',
        '[good](https://a.example)',
    ].join('\n\n');
    await show({
        sheet: {
            reading,
            sources: [{ title: 'Trick', url: 'javascript:alert(1)' }],
        },
    });
    expect(document.querySelector('script, img')).toBeNull();
    const links = screen
        .getAllByRole('link')
        .map(link => [link.textContent, link.getAttribute('href')]);
    expect(links).toEqual([
        ['‹ Study', '/study'],
        ['good', 'https://a.example'],
    ]);
    const good = screen.getByRole('link', { name: 'good' });
    expect(good.getAttribute('target')).toBe('_blank');
    expect(good.getAttribute('rel')).toBe('noreferrer');
    screen.getByText('Trick');
});

it('says when the lesson is not there', async () => {
    mocks.getLesson.mockResolvedValue(null);
    render(
        <QueryClientProvider client={queryClient}>
            <MemoryRouter initialEntries={['/study/l1']}>
                <Routes>
                    <Route path='/study/:lessonId' element={<LessonPage />} />
                </Routes>
            </MemoryRouter>
        </QueryClientProvider>
    );
    await screen.findByText("This lesson isn't here anymore.");
    expect(
        screen.getByRole('link', { name: '‹ Study' }).getAttribute('href')
    ).toBe('/study');
});
