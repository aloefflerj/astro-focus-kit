import { useState } from 'react';
import forms from '../../common/css/forms.module.scss';
import style from './Study.module.scss';

/** Something to say to Claude, which does its part in a chat. */
export function TellClaude({ say }: { say: string }) {
    const [copied, setCopied] = useState(false);

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(say);
            setCopied(true);
        } catch {
            // Without permission, the text can still be selected
        }
    };

    return (
        <div className={style.tell}>
            <p>
                Tell Claude: <strong>{say}</strong>
            </p>
            <button
                type='button'
                className={`${forms.button} ${forms.plain}`}
                aria-label={`Copy: ${say}`}
                onClick={copy}
            >
                Copy
            </button>
            <span role='status'>{copied && 'Copied'}</span>
        </div>
    );
}
