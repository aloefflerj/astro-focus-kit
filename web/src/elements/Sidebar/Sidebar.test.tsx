import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { Sidebar } from './Sidebar';

vi.mock('../../contexts/AuthProvider', async () => ({
    AuthContext: (await import('react')).createContext({ logout: vi.fn() }),
}));

it('opens the whole menu on a phone, and closes it after a choice', () => {
    render(
        <MemoryRouter>
            <Sidebar />
        </MemoryRouter>
    );
    const button = screen.getByRole('button', { name: 'Menu' });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(button.textContent).toBe('Close');
    fireEvent.click(screen.getByRole('link', { name: 'TRACKS' }));
    expect(button.getAttribute('aria-expanded')).toBe('false');
});
