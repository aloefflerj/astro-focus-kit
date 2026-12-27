import { ReactNode, SyntheticEvent, useEffect, useRef } from 'react';
import forms from '../../common/css/forms.module.scss';
import style from './World.module.scss';

/** Opens over the page as soon as it is drawn. Escape and a click outside close it. */
export function Dialog({
    label,
    wide = false,
    onClose,
    children,
}: {
    label: string;
    /** Takes the whole window. */
    wide?: boolean;
    onClose: () => void;
    children: ReactNode;
}) {
    const ref = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        const dialog = ref.current;
        dialog?.showModal();
        return () => dialog?.close();
    }, []);

    const onCancel = (event: SyntheticEvent) => {
        // The file chooser also says "cancel", from inside
        if (event.target !== ref.current) return;
        event.preventDefault();
        onClose();
    };

    return (
        <dialog
            ref={ref}
            aria-label={label}
            className={wide ? style.wide : `${forms.panel} ${style.dialog}`}
            onCancel={onCancel}
            onPointerDown={event => event.target === ref.current && onClose()}
        >
            {/* A click on the dialog itself is then always one outside */}
            <div className={style.inside}>{children}</div>
        </dialog>
    );
}
