import { MouseEvent, PointerEvent, useEffect, useRef, useState } from 'react';
import forms from '../../common/css/forms.module.scss';
import { Dialog } from './Dialog';
import style from './World.module.scss';

/** The whole window. A click goes closer still, and dragging moves around. */
export function Closer({ url, alt, onClose }: { url: string; alt: string; onClose: () => void }) {
    const frame = useRef<HTMLDivElement>(null);
    const drag = useRef({ x: 0, y: 0, left: 0, top: 0, moved: false });
    const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);

    // Keeps the place that was clicked in the middle
    useEffect(() => {
        const box = frame.current;
        if (!box || !zoom) return;
        box.scrollLeft = zoom.x * box.scrollWidth - box.clientWidth / 2;
        box.scrollTop = zoom.y * box.scrollHeight - box.clientHeight / 2;
    }, [zoom]);

    const onClick = (event: MouseEvent<HTMLButtonElement>) => {
        if (drag.current.moved) return;
        if (zoom) return setZoom(null);
        const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
        const byKeyboard = event.detail === 0;
        setZoom({
            x: byKeyboard ? 0.5 : (event.clientX - left) / width,
            y: byKeyboard ? 0.5 : (event.clientY - top) / height,
        });
    };

    const onPointerDown = ({ clientX: x, clientY: y }: PointerEvent) => {
        const { scrollLeft: left = 0, scrollTop: top = 0 } = frame.current ?? {};
        drag.current = { x, y, left, top, moved: false };
    };

    // Fingers scroll by themselves
    const onPointerMove = (event: PointerEvent) => {
        const box = frame.current;
        if (!box || event.pointerType !== 'mouse' || event.buttons !== 1) return;
        const { x, y, left, top } = drag.current;
        if (Math.hypot(event.clientX - x, event.clientY - y) > 5) drag.current.moved = true;
        box.scrollLeft = left - (event.clientX - x);
        box.scrollTop = top - (event.clientY - y);
    };

    return (
        <Dialog label='Picture up close' wide onClose={onClose}>
            <div
                ref={frame}
                className={`${style.frame} ${zoom ? style.zoomed : ''}`}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
            >
                <button
                    className={style.closerPicture}
                    aria-label={zoom ? 'Show all of it' : 'Go closer'}
                    onClick={onClick}
                >
                    <img src={url} alt={alt} draggable={false} />
                </button>
            </div>
            <button className={`${forms.button} ${style.close}`} onClick={onClose}>
                Close
            </button>
        </Dialog>
    );
}
