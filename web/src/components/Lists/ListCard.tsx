import { List, ListItem } from '@afk/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useListsApi } from '../../services/lists/useListsApi';
import { AddForm } from '../AddForm/AddForm';
import forms from '../../common/css/forms.module.scss';
import style from './Lists.module.scss';

/** Shows a tick right away, so that many can be ticked on a slow phone. */
function Item({ item }: { item: ListItem }) {
    const queryClient = useQueryClient();
    const { setListItemDone } = useListsApi();
    const ticking = useMutation(
        (done: boolean) => setListItemDone(item.id, done),
        { onSettled: () => queryClient.invalidateQueries(['lists']) }
    );
    const done =
        ticking.isLoading && ticking.variables !== undefined
            ? ticking.variables
            : item.done;

    return (
        <li>
            <label className={forms.check}>
                <input
                    type='checkbox'
                    checked={done}
                    disabled={ticking.isLoading}
                    onChange={() => ticking.mutate(!done)}
                />
                <span className={done ? style.done : ''}>{item.text}</span>
            </label>
        </li>
    );
}

export function ListCard({ list }: { list: List }) {
    const { id, name, items } = list;
    const queryClient = useQueryClient();
    const { addListItem, deleteList, deleteListItems, renameList } =
        useListsApi();
    const [renaming, setRenaming] = useState(false);
    const onSettled = () => queryClient.invalidateQueries(['lists']);
    const clearing = useMutation(deleteListItems, { onSettled });
    const deleting = useMutation(() => deleteList(id), { onSettled });
    const ticked = items.filter(({ done }) => done).map(item => item.id);

    return (
        <section className={`${forms.panel} ${style.card}`}>
            <h2>{name}</h2>
            {renaming && (
                <AddForm
                    label='New name'
                    button='Rename'
                    maxLength={60}
                    queryKey='lists'
                    initial={name}
                    onSave={text => renameList(id, text)}
                    onSaved={() => setRenaming(false)}
                />
            )}
            {items.length === 0 && <p>Nothing here yet.</p>}
            <ul>
                {items.map(item => (
                    <Item key={item.id} item={item} />
                ))}
            </ul>
            <AddForm
                label={`Add to ${name}`}
                button='Add'
                maxLength={200}
                queryKey='lists'
                onSave={text => addListItem(id, text)}
            />
            <div className={forms.row}>
                {ticked.length > 0 && (
                    <button
                        className={`${forms.button} ${forms.plain}`}
                        aria-label={`Clear ticked in ${name}`}
                        disabled={clearing.isLoading}
                        onClick={() => clearing.mutate(ticked)}
                    >
                        Clear ticked
                    </button>
                )}
                <button
                    className={`${forms.button} ${forms.plain}`}
                    aria-label={`Rename ${name}`}
                    aria-expanded={renaming}
                    onClick={() => setRenaming(!renaming)}
                >
                    Rename
                </button>
                <button
                    className={`${forms.button} ${forms.plain}`}
                    aria-label={`Delete ${name}`}
                    disabled={deleting.isLoading}
                    onClick={() =>
                        confirm(`Delete "${name}" and everything in it?`) &&
                        deleting.mutate()
                    }
                >
                    Delete
                </button>
            </div>
        </section>
    );
}
