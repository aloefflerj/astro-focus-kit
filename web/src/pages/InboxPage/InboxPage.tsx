import { useQuery } from '@tanstack/react-query';
import { AddForm } from '../../components/AddForm/AddForm';
import { InboxCard } from '../../components/Inbox/InboxCard';
import { useInboxApi } from '../../services/inbox/useInboxApi';
import { useListsApi } from '../../services/lists/useListsApi';
import { DashboardLayoutPage } from '../DashboardLayoutPage';
import forms from '../../common/css/forms.module.scss';
import style from '../../components/Inbox/Inbox.module.scss';

export function InboxPage() {
    const { getInbox, addToInbox } = useInboxApi();
    const { getLists } = useListsApi();
    const { data: items = [], isLoading, isError } = useQuery(
        ['inbox'],
        getInbox
    );
    const { data: lists = [] } = useQuery(['lists'], getLists);

    return (
        <DashboardLayoutPage loading={isLoading}>
            <div className={forms.page}>
                <header>
                    <h1>Inbox</h1>
                    <p>
                        Write things down now and sort them later. Only what you
                        do today becomes a task, which blocks your sites until it
                        is done.
                    </p>
                </header>
                <section className={forms.panel}>
                    <AddForm
                        label='Write it down for later'
                        button='Save'
                        maxLength={200}
                        queryKey='inbox'
                        onSave={addToInbox}
                    />
                </section>
                {isError && (
                    <p>Could not load your inbox. Refresh the page to try again.</p>
                )}
                {!isLoading && !isError && items.length === 0 && (
                    <p>Nothing to sort.</p>
                )}
                <ul className={style.items}>
                    {items.map(item => (
                        <InboxCard key={item.id} item={item} lists={lists} />
                    ))}
                </ul>
            </div>
        </DashboardLayoutPage>
    );
}
