import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useInboxApi } from '../../services/inbox/useInboxApi';
import { AddForm } from '../AddForm/AddForm';
import forms from '../../common/css/forms.module.scss';
import style from './Inbox.module.scss';

export function QuickCapture() {
    const { getInbox, addToInbox } = useInboxApi();
    const { data: items } = useQuery(['inbox'], getInbox);

    return (
        <section className={`${forms.panel} ${style.capture}`}>
            <AddForm
                label='Write it down for later'
                button='Save'
                maxLength={200}
                queryKey='inbox'
                onSave={addToInbox}
            />
            <Link to='/inbox'>
                {items
                    ? `Inbox: ${items.length ? `${items.length} to sort` : 'empty'}`
                    : 'Inbox'}
            </Link>
        </section>
    );
}
