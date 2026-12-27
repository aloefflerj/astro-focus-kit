import { Sheep } from '@afk/shared/world';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useWorldApi } from '../../services/world/useWorldApi';
import forms from '../../common/css/forms.module.scss';
import { PictureDialog } from './PictureDialog';

/** One of your own. */
export function Picture({ sheep, onClose }: { sheep: Sheep; onClose: () => void }) {
    const { id, createdAt, note, day } = sheep;
    const queryClient = useQueryClient();
    const { getPicture, deleteSheep } = useWorldApi();
    const { data: picture, isLoading } = useQuery(
        ['picture', id, createdAt],
        () => getPicture(id),
        // It never changes, and reading it again would use the free quota
        { staleTime: Infinity }
    );
    const deleting = useMutation(() => deleteSheep(id), {
        onSuccess: onClose,
        onSettled: () => queryClient.invalidateQueries(['world']),
    });

    return (
        <PictureDialog
            picture={picture}
            note={note}
            day={day}
            message={isLoading ? 'Loading…' : 'Could not load this picture. Try again.'}
            onClose={onClose}
        >
            <button
                className={`${forms.button} ${forms.plain}`}
                disabled={deleting.isLoading}
                onClick={() =>
                    confirm('Delete this picture and its sheep? Astro keeps no other copy.') &&
                    deleting.mutate()
                }
            >
                Delete
            </button>
        </PictureDialog>
    );
}
