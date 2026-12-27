import { TrackInput } from '@afk/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { TrackCard } from '../../components/Tracks/TrackCard';
import { TrackForm } from '../../components/Tracks/TrackForm';
import { useTracksApi } from '../../services/tracks/useTracksApi';
import { DashboardLayoutPage } from '../DashboardLayoutPage';
import forms from '../../common/css/forms.module.scss';
import style from '../../components/Tracks/Tracks.module.scss';

export function TracksPage() {
    const queryClient = useQueryClient();
    const { getTracks, createTrack } = useTracksApi();
    // A new key gives an empty form after each track that is saved
    const [formKey, setFormKey] = useState(0);

    const { data: tracks = [], isLoading, isError } = useQuery(
        ['tracks'],
        getTracks
    );
    const creating = useMutation((input: TrackInput) => createTrack(input), {
        onSuccess: () => setFormKey(key => key + 1),
        onSettled: () => queryClient.invalidateQueries(['tracks']),
    });

    return (
        <DashboardLayoutPage loading={isLoading}>
            <div className={forms.page}>
                <header>
                    <h1>Tracks</h1>
                    <p>
                        Anything with an amount to finish. Astro works out how much
                        to do each day, or follows a weekly target.
                    </p>
                </header>
                {isError && (
                    <p>Could not load your tracks. Refresh the page to try again.</p>
                )}
                <div className={style.grid}>
                    {tracks.map(track => (
                        <TrackCard key={track.id} track={track} />
                    ))}
                </div>
                <TrackForm
                    key={formKey}
                    title='Add a track'
                    saving={creating.isLoading}
                    onSave={creating.mutate}
                />
            </div>
        </DashboardLayoutPage>
    );
}
