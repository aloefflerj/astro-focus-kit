import moment from 'moment';
import { ReactNode, useEffect, useState } from 'react';
import forms from '../../common/css/forms.module.scss';
import { Closer } from './Closer';
import { Dialog } from './Dialog';
import style from './World.module.scss';

/** The picture of a sheep. A click on it opens it closer. */
export function PictureDialog({
    picture,
    note,
    day,
    message,
    onClose,
    children,
}: {
    picture?: Uint8Array | null;
    note: string;
    day: string;
    /** Shown while there is no picture. */
    message: string;
    onClose: () => void;
    /** More buttons. */
    children?: ReactNode;
}) {
    const [closer, setCloser] = useState(false);
    const [url, setUrl] = useState<string>();

    useEffect(() => {
        if (!picture) return;
        const type = picture[0] === 0xff ? 'image/jpeg' : 'image/webp';
        const made = URL.createObjectURL(new Blob([picture as BlobPart], { type }));
        setUrl(made);
        return () => {
            URL.revokeObjectURL(made);
            setUrl(undefined);
        };
    }, [picture]);

    const date = day && moment(day).format('D MMMM YYYY');
    const alt = note || (date ? `Picture of ${date}` : 'Picture');

    return (
        <>
            <Dialog label={alt} onClose={onClose}>
                {url ? (
                    <button
                        className={style.picture}
                        aria-label='See it closer'
                        onClick={() => setCloser(true)}
                    >
                        <img src={url} alt={alt} />
                    </button>
                ) : (
                    <p>{message}</p>
                )}
                {note && <p className={style.note}>{note}</p>}
                {date && <p>{date}</p>}
                <div className={forms.row}>
                    <button className={forms.button} onClick={onClose}>
                        Close
                    </button>
                    {children}
                </div>
            </Dialog>
            {closer && url && <Closer url={url} alt={alt} onClose={() => setCloser(false)} />}
        </>
    );
}
