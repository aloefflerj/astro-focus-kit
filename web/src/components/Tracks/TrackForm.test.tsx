import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { TrackForm } from './TrackForm';

const onSave = vi.fn();
const type = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Save' });

beforeEach(() => {
    onSave.mockReset();
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 26, 9) });
    render(<TrackForm title='Add a track' saving={false} onSave={onSave} />);
    type('Name', ' Compilers ');
    type('Counted in', 'topics');
    type('Total', '12');
    type('Finish by', '2026-12-31');
});
afterEach(() => vi.useRealTimers());

it('shows the daily share and saves', () => {
    screen.getByText('topics per study day: about 2. Study days left: 6.');
    fireEvent.click(save());
    expect(onSave).toHaveBeenCalledWith({
        name: 'Compilers',
        unit: 'topics',
        total: 12,
        done: 0,
        dueDay: '2026-12-31',
        studyDays: [0, 1, 2, 3, 4, 5, 6],
        weekTarget: null,
    });
});

it('plans per week and says when it ends', () => {
    type('Plan it', 'week');
    expect(screen.queryByLabelText('Sat')).toBeNull();
    for (const amount of ['', '0', '1.5']) {
        type('Each week', amount);
        expect(save().disabled).toBe(true);
    }
    type('Each week', '6');
    // Today is Saturday: this week counts, and the next one ends after the due day
    screen.getByText('At this pace it ends by 31 Dec 2026.');
    type('Each week', '4');
    screen.getByText(
        'At this pace it ends by 10 Jan 2027, after the due date. To finish in time: 6 a week.'
    );
    fireEvent.click(save());
    expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ weekTarget: 4, studyDays: [0, 1, 2, 3, 4, 5, 6] })
    );
});

it('uses only the chosen weekdays', () => {
    for (const day of ['Sat', 'Sun']) fireEvent.click(screen.getByLabelText(day));
    screen.getByText('topics per study day: about 3. Study days left: 4.');
});

it.each([
    ['Already done', '13'],
    ['Total', '1.5'],
    ['Total', ''],
    ['Name', '   '],
    ['Finish by', ''],
])('cannot save when %s is "%s"', (label, value) => {
    type(label, value);
    expect(save().disabled).toBe(true);
});

it('needs at least one weekday', () => {
    for (const day of ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'])
        fireEvent.click(screen.getByLabelText(day));
    screen.getByText('Choose at least one weekday.');
    expect(save().disabled).toBe(true);
});
