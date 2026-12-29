import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { Sidebar } from './Sidebar';

const { logout } = vi.hoisted(() => ({ logout: vi.fn() }));
vi.mock('../../contexts/AuthProvider', async () => ({
    AuthContext: (await import('react')).createContext({ logout }),
}));

const open = (address = '/today') =>
    render(
        <MemoryRouter initialEntries={[address]}>
            <Sidebar />
        </MemoryRouter>
    );
const group = (name: string) => screen.getByRole('button', { name });
const isOpen = (name: string) => group(name).getAttribute('aria-expanded') === 'true';
const page = (name: string) => screen.queryByRole('link', { name });

beforeEach(() => vi.clearAllMocks());

it('always shows the pages for every day', () => {
    open();
    for (const name of ['TODAY', 'INBOX', 'WEEK', 'Settings'])
        expect(page(name)).not.toBeNull();
    for (const name of ['Plan', 'Grow', 'Look back', 'Fun'])
        expect(isOpen(name)).toBe(false);
    expect(page('Study')).toBeNull();
});

it('opens one group at a time, without leaving the page', () => {
    open();
    fireEvent.click(group('Grow'));
    expect(page('Study')?.getAttribute('href')).toBe('/study');
    fireEvent.click(group('Plan'));
    expect(page('Study')).toBeNull();
    expect(page('Goals')).not.toBeNull();
    expect(page('TODAY')?.getAttribute('aria-current')).toBe('page');
    fireEvent.click(group('Plan'));
    expect(page('Goals')).toBeNull();
});

it.each([
    ['/study', 'Grow'],
    ['/study/some-lesson', 'Grow'],
    ['/lists', 'Plan'],
    ['/journal?week=2026-12-20', 'Look back'],
    ['/world', 'Fun'],
])('at %s, the group %s is open', (address, name) => {
    open(address);
    expect(isOpen(name)).toBe(true);
});

it('does not take one address for another that begins the same', () => {
    open('/worldwide');
    expect(isOpen('Fun')).toBe(false);
});

it('marks the group of the current page also when it is closed', () => {
    open('/study');
    fireEvent.click(group('Grow'));
    expect(isOpen('Grow')).toBe(false);
    expect(group('Grow').className).toContain('active');
    expect(group('Plan').className).not.toContain('active');
});

it('logs out', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }));
    expect(logout).toHaveBeenCalled();
});

it('opens the whole menu on a phone, and closes it after a choice', () => {
    open();
    const button = screen.getByRole('button', { name: 'Menu' });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(button.textContent).toBe('Close');
    // There the styles show every group
    fireEvent.click(screen.getByRole('link', { name: 'Tracks', hidden: true }));
    expect(button.getAttribute('aria-expanded')).toBe('false');
});
