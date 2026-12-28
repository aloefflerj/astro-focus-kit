import Markdown from 'react-markdown';
import style from './Study.module.scss';

/** A link that leaves Astro. Anything that isn't https is only text. */
export function SafeLink({
    href,
    children,
}: {
    href?: string;
    children?: React.ReactNode;
}) {
    if (!href?.startsWith('https://')) return <>{children}</>;
    return (
        <a href={href} target='_blank' rel='noreferrer'>
            {children}
        </a>
    );
}

/** Markdown from a lesson. HTML in it is shown as text, and images are left out. */
export function Reading({ children }: { children: string }) {
    return (
        <div className={style.reading}>
            <Markdown
                disallowedElements={['img']}
                components={{
                    a: ({ href, children }) => (
                        <SafeLink href={href}>{children}</SafeLink>
                    ),
                }}
            >
                {children}
            </Markdown>
        </div>
    );
}
