import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Card } from '../../components/Card/Card';

import { Option } from '../../elements/Sidebar/Option';
import { CommonLayoutPage } from '../CommonLayoutPage';
import style from './LandingPage.module.scss';
import char from '../../assets/img/wizard-landing-page.png';
import { Modal } from '../../components/Modal/Modal';
import { useModalContext } from '../../hooks/useModalContext';
import { openSite } from '../../common/utils/openSite';
import quotes from '../../data/quotes.json';
import {
    IBlockedSite,
    useBlockPageApi,
} from '../../services/sessions/useBlockPageApi';

export function LandingPage({ block = false }: { block: boolean }) {
    return block ? <BlockPage /> : <Landing />;
}

function BlockPage() {
    const { siteId } = useParams();
    const navigate = useNavigate();
    const { getBlockedSite, startProcrastinating, stopProcrastinating } =
        useBlockPageApi();

    const [site, setSite] = useState<IBlockedSite | null>(null);
    const [reason, setReason] = useState('');
    const [loading, setLoading] = useState(false);
    // State updates are too late to stop the second click of a double click
    const saving = useRef(false);

    useEffect(() => {
        if (siteId === undefined) return;

        setLoading(true);
        getBlockedSite(siteId)
            .then(setSite)
            .catch(() => alert('Could not load this page. Refresh to try again.'))
            .finally(() => setLoading(false));
    }, [siteId]);

    const unlock = () => {
        saving.current = false;
        setLoading(false);
    };

    useEffect(() => {
        // The browser's Back button can bring this page back exactly as it was left
        const onPageShow = (event: PageTransitionEvent) => {
            if (event.persisted) unlock();
        };
        window.addEventListener('pageshow', onPageShow);
        return () => window.removeEventListener('pageshow', onPageShow);
    }, []);

    const save = async (action: () => Promise<void>, next: () => void) => {
        if (saving.current) return;
        saving.current = true;
        setLoading(true);
        try {
            await action();
            // Stays locked: this page can remain visible while the next one opens
            next();
        } catch {
            alert('Could not save. Try again.');
            unlock();
        }
    };

    const goToTasks = () => save(stopProcrastinating, () => navigate('/'));

    const goAnyway = (blockedSite: IBlockedSite) => {
        const content = reason.trim();
        if (!content) {
            alert('Write a reason first');
            return;
        }
        return save(
            () => startProcrastinating(blockedSite, content),
            () => openSite(blockedSite.url)
        );
    };

    return (
        <Landing
            loading={loading}
            blocked={{
                site,
                reason,
                onReasonChange: setReason,
                onGoToTasks: goToTasks,
                onGoAnyway: goAnyway,
            }}
        />
    );
}

interface IBlocked {
    site: IBlockedSite | null;
    reason: string;
    onReasonChange: (reason: string) => void;
    onGoToTasks: () => void;
    onGoAnyway: (site: IBlockedSite) => void;
}

function Landing({
    loading = false,
    blocked,
}: {
    loading?: boolean;
    blocked?: IBlocked;
}) {
    const navigate = useNavigate();
    const { openModal } = useModalContext();
    const [quote] = useState(
        () => quotes[Math.floor(Math.random() * quotes.length)]
    );

    const focusUntil = blocked?.site?.focusUntil ?? 0;
    const focusEnd =
        focusUntil > Date.now() &&
        new Date(focusUntil).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
        });

    const renderMainLayout = () => {
        const blockLayout = blocked && (
            <>
                <div className={style.emptyElementTop}></div>
                <div className={style.emptyElementMiddle}></div>
                <div className={style.quoteWrapper}>
                    <Card type='default'>
                        <h2>{blocked.site?.url ?? 'Site'} blocked.</h2>
                        {focusEnd && <p>You are focusing until {focusEnd}.</p>}
                        {blocked.site && <p>Do you want to go anyway?</p>}
                    </Card>
                </div>
                <div className={style.emptyElementMiddle}></div>
                <div className={style.buttonWrapper}>
                    <div className={style.shineOutline}>
                        <button onClick={blocked.onGoToTasks}>
                            <Option title='Go Back to Tasks' />
                        </button>
                    </div>
                    {blocked.site && (
                        <div className={style.shineOutline}>
                            <button onClick={e => openModal(e, 'goAnyway')}>
                                <Option title='I Want to Go Anyway' />
                            </button>
                        </div>
                    )}
                </div>
                <div className={style.emptyElementMiddle}></div>
                <div className={style.quoteWrapperBlocked}>
                    <p>{quote.q}</p>
                    <small>{quote.a}</small>
                </div>
                <div className={style.emptyElementBottom}></div>
            </>
        );

        const simpleQuotesLayout = (
            <>
                <div className={style.emptyElementTop}></div>
                <div className={style.quoteWrapper}>
                    <Card type='default'>
                        <h2>{quote.q}</h2>
                        <h4>{quote.a}</h4>
                    </Card>
                </div>
                <div className={style.emptyElementBottom}></div>
            </>
        );
        return blockLayout ?? simpleQuotesLayout;
    };

    return (
        <CommonLayoutPage loading={loading}>
            <div className={`${style.landingPage} landingPage`}>
                <button className={style.goBackButton} onClick={() => navigate('/')}>
                    <Option title='«' />
                </button>
                {renderMainLayout()}
                {blocked?.site && (
                    <Modal modalId='goAnyway' overlay='blockPageOverlay'>
                        <div className={style.goAnywayModalContent}>
                            <h3>Why do You Want to Procrastinate?</h3>
                            <textarea
                                className='input'
                                placeholder='do you have any reason to go procrastinate?'
                                rows={10}
                                name='description'
                                maxLength={2000}
                                value={blocked.reason}
                                onChange={e => blocked.onReasonChange(e.target.value)}
                            />
                            <button onClick={() => blocked.onGoAnyway(blocked.site!)}>
                                <Option type='small' title='GO' />
                            </button>
                        </div>
                    </Modal>
                )}
                <footer className={style.ground}></footer>
                <div className={style.char}>
                    <img src={char} alt='char' />
                </div>
                <div className={style.bgAnimation}>
                    <div className={style.stars}></div>
                    <div className={style.stars2}></div>
                    <div className={style.stars3}></div>
                    <div className={style.stars4}></div>
                </div>
            </div>
        </CommonLayoutPage>
    );
}
