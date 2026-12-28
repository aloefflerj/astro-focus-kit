import type { Server } from 'node:http';

export function createFakeGoogle(): { server: Server; endAll(): void };
