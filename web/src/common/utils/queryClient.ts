import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
    defaultOptions: {
        mutations: {
            // Fail right away when offline, instead of waiting without a word
            networkMode: 'always',
            onError: () => alert('Could not save. Try again.'),
        },
    },
});
