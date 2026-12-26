import type { Task } from '@afk/shared';
import type { DropResult } from '@hello-pangea/dnd';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { currentWeekDays } from '../../common/utils/currentWeekDays';
import { queryClient } from '../../common/utils/queryClient';
import { ModalProvider } from '../../contexts/ModalProvider';
import { Week } from './Week';

const mocks = vi.hoisted(() => ({
    listTasksBetween: vi.fn(),
    moveTasks: vi.fn(),
    notifyExtension: vi.fn(),
    drop: (() => undefined) as (result: unknown) => void,
}));

vi.mock('../../config/firebase', () => ({ auth: {}, db: 'db' }));
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ uid: 'u1' }) }));
vi.mock('../../services/extensionBridge', () => ({
    notifyExtension: mocks.notifyExtension,
}));
vi.mock('@afk/shared', async importOriginal => ({
    ...(await importOriginal<object>()),
    listTasksBetween: mocks.listTasksBetween,
    moveTasks: mocks.moveTasks,
}));
// jsdom has no layout to drag in, so the test drops tasks by calling onDragEnd
vi.mock('@hello-pangea/dnd', () => ({
    DragDropContext: (props: { children: JSX.Element; onDragEnd: never }) => {
        mocks.drop = props.onDragEnd;
        return props.children;
    },
    Droppable: ({ children }: { children: (p: object) => JSX.Element }) =>
        children({ droppableProps: {} }),
    Draggable: (props: { index: number; children: (p: object) => JSX.Element }) => (
        <div data-testid='draggable' data-index={props.index}>
            {props.children({ draggableProps: {}, dragHandleProps: {} })}
        </div>
    ),
}));

const [monday, tuesday] = currentWeekDays().slice(1, 3);
const task = (id: string, order: number): Task => ({
    id,
    order,
    day: monday.date,
    title: `task ${id}`,
    description: '',
    type: 'binary',
    status: 'onCourse',
    urgent: false,
    important: false,
    conclusionDate: null,
});

const shown = () =>
    screen
        .getAllByTestId('draggable')
        .map(node => `${node.dataset.index}:${/task \w/.exec(node.textContent!)![0]}`);

const drop = (draggableId: string, day: string, index: number) =>
    act(async () =>
        mocks.drop({
            draggableId,
            source: { droppableId: monday.date, index: 0 },
            destination: { droppableId: day, index },
        } as DropResult)
    );

beforeEach(async () => {
    vi.resetAllMocks();
    vi.stubGlobal('alert', vi.fn());
    queryClient.clear();
    mocks.listTasksBetween.mockResolvedValue([task('a', 0), task('b', 2), task('c', 5)]);
    render(
        <QueryClientProvider client={queryClient}>
            <ModalProvider>
                <Week />
            </ModalProvider>
        </QueryClientProvider>
    );
    await screen.findByText('task a');
});

it('loads only the visible week', () => {
    const days = currentWeekDays();
    expect(mocks.listTasksBetween).toHaveBeenCalledWith(
        'db',
        'u1',
        days[0].date,
        days[6].date
    );
    expect(days[0].date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
});

it('numbers tasks without gaps for dragging', () => {
    expect(shown()).toEqual(['0:task a', '1:task b', '2:task c']);
});

it('shows and saves the new order after a drop', async () => {
    mocks.moveTasks.mockResolvedValue(undefined);
    await drop('a', tuesday.date, 0);
    expect(mocks.moveTasks).toHaveBeenCalledWith('db', 'u1', [
        { id: 'b', day: monday.date, order: 0 },
        { id: 'c', day: monday.date, order: 1 },
        { id: 'a', day: tuesday.date, order: 0 },
    ]);
    await waitFor(() => expect(mocks.notifyExtension).toHaveBeenCalled());
    expect(shown()).toEqual(['0:task b', '1:task c', '0:task a']);
});

it('returns to the saved order when saving fails', async () => {
    mocks.moveTasks.mockRejectedValue(new Error('offline'));
    await drop('a', tuesday.date, 0);
    await waitFor(() =>
        expect(alert).toHaveBeenCalledWith('Could not save. Try again.')
    );
    expect(shown()).toEqual(['0:task a', '1:task b', '2:task c']);
});
