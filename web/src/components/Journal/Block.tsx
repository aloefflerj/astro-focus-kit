import { ReactNode, useId } from 'react';
import style from './Journal.module.scss';

/** A part of the newspaper, with its title. */
export function Block({ title, children }: { title: string; children: ReactNode }) {
    const id = useId();
    return (
        <section aria-labelledby={id} className={style.block}>
            <h3 id={id}>{title}</h3>
            {children}
        </section>
    );
}
