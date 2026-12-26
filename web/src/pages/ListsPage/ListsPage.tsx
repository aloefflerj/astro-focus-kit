import { useQuery } from '@tanstack/react-query';
import { AddForm } from '../../components/AddForm/AddForm';
import { ListCard } from '../../components/Lists/ListCard';
import { useListsApi } from '../../services/lists/useListsApi';
import { DashboardLayoutPage } from '../DashboardLayoutPage';
import forms from '../../common/css/forms.module.scss';
import style from '../../components/Lists/Lists.module.scss';

export function ListsPage() {
    const { getLists, createList } = useListsApi();
    const { data: lists = [], isLoading, isError } = useQuery(
        ['lists'],
        getLists
    );

    return (
        <DashboardLayoutPage loading={isLoading}>
            <div className={forms.page}>
                <header>
                    <h1>Lists</h1>
                    <p>Shopping, food, films to watch. They never block your sites.</p>
                </header>
                {isError && (
                    <p>Could not load your lists. Refresh the page to try again.</p>
                )}
                <div className={style.grid}>
                    {lists.map(list => (
                        <ListCard key={list.id} list={list} />
                    ))}
                </div>
                <section className={forms.panel}>
                    <AddForm
                        label='New list'
                        button='Add list'
                        maxLength={60}
                        queryKey='lists'
                        onSave={createList}
                    />
                </section>
            </div>
        </DashboardLayoutPage>
    );
}
