import { InboxItem, List } from '@afk/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useInboxApi } from '../../services/inbox/useInboxApi';
import forms from '../../common/css/forms.module.scss';
import style from './Inbox.module.scss';

export function InboxCard({ item, lists }: { item: InboxItem; lists: List[] }) {
    const { id, text } = item;
    const queryClient = useQueryClient();
    const { inboxToToday, inboxToList, deleteInboxItem } = useInboxApi();
    const [chosen, setChosen] = useState('');
    const listId = chosen || lists[0]?.id;

    const sorting = useMutation((sort: () => Promise<void>) => sort(), {
        onSettled: () =>
            Promise.all(
                ['inbox', 'tasks', 'lists'].map(key =>
                    queryClient.invalidateQueries([key])
                )
            ),
    });

    return (
        <li className={`${forms.panel} ${style.card}`}>
            <p>{text}</p>
            <div className={forms.row}>
                <button
                    className={forms.button}
                    aria-label={`Do today: ${text}`}
                    disabled={sorting.isLoading}
                    onClick={() => sorting.mutate(() => inboxToToday(id))}
                >
                    Do today
                </button>
                {listId && (
                    <div className={style.toList}>
                        <select
                            aria-label={`List for: ${text}`}
                            value={listId}
                            onChange={e => setChosen(e.target.value)}
                        >
                            {lists.map(list => (
                                <option key={list.id} value={list.id}>
                                    {list.name}
                                </option>
                            ))}
                        </select>
                        <button
                            className={`${forms.button} ${forms.plain}`}
                            aria-label={`Add to list: ${text}`}
                            disabled={sorting.isLoading}
                            onClick={() =>
                                sorting.mutate(() => inboxToList(id, listId))
                            }
                        >
                            Add to list
                        </button>
                    </div>
                )}
                <button
                    className={`${forms.button} ${forms.plain}`}
                    aria-label={`Delete: ${text}`}
                    disabled={sorting.isLoading}
                    onClick={() =>
                        confirm(`Delete "${text}"?`) &&
                        sorting.mutate(() => deleteInboxItem(id))
                    }
                >
                    Delete
                </button>
            </div>
        </li>
    );
}
