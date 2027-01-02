import { useQuery } from '@tanstack/react-query';
import { useContext, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import logoCard from '../../assets/img/star.svg';
import wizard from '../../assets/img/wizard.png';
import { Card } from '../../components/Card/Card';
import { portraits } from '../../components/Team/portraits';
import { AuthContext } from '../../contexts/AuthProvider';
import { useTeamApi } from '../../services/team/useTeamApi';
import { Option } from './Option';
import { DAILY, groupAt, GROUPS } from './pages';
import style from './Sidebar.module.scss';

export function Sidebar() {
    const auth = useContext(AuthContext);
    const navigate = useNavigate();
    const current = groupAt(useLocation().pathname);
    const [group, setGroup] = useState(current);
    // Only for the phone, where the menu is closed until it is asked for
    const [open, setOpen] = useState(false);
    const { getTeam } = useTeamApi();
    // The menu is drawn again on every page, which shouldn't read the team each time
    const { data: team, isLoading } = useQuery(['team'], getTeam, {
        staleTime: 5 * 60 * 1000,
    });
    const partner = team?.partner ?? 'astrowizzy';

    const handleLogout = async () => {
        auth.logout();
        navigate('/login');
    };
    const close = () => setOpen(false);

    return (
        <aside className={style.sidebar}>
            <nav className={style.phoneBar} aria-label='Shortcuts'>
                <NavLink to='/today'>Today</NavLink>
                <NavLink to='/inbox'>Inbox</NavLink>
                <NavLink to='/lists'>Lists</NavLink>
                <button
                    aria-expanded={open}
                    aria-controls='menu'
                    onClick={() => setOpen(!open)}
                >
                    {open ? 'Close' : 'Menu'}
                </button>
            </nav>
            <nav
                id='menu'
                aria-label='Pages'
                className={`${style.menu} ${open ? style.open : ''}`}
            >
                <NavLink to='/' end className={`${style.wideOnly} ${style.logo}`}>
                    <Card type='logo'>
                        <img src={logoCard} alt='' />
                        <h1>ASTRO FOCUS KIT</h1>
                        <img src={logoCard} alt='' />
                    </Card>
                </NavLink>
                <NavLink to='/quotes' className={style.wideOnly} aria-label='Quotes'>
                    <Card type='planetOption'>
                        <img
                            // The wizard has his original drawing here
                            src={partner === 'astrowizzy' ? wizard : portraits[partner]}
                            alt=''
                            // Not the wizard first and then someone else
                            className={isLoading ? style.loading : ''}
                        />
                    </Card>
                </NavLink>
                <ul className={style.daily}>
                    {DAILY.map(({ title, to }) => (
                        <li key={to}>
                            <NavLink to={to} onClick={close}>
                                <Option title={title} />
                            </NavLink>
                        </li>
                    ))}
                </ul>
                {GROUPS.map(({ name, pages }) => {
                    const id = `group-${name.replace(' ', '-')}`;
                    return (
                        <div key={name} className={style.group}>
                            <button
                                className={name === current ? 'active' : ''}
                                aria-expanded={name === group}
                                aria-controls={id}
                                onClick={() => setGroup(name === group ? null : name)}
                            >
                                {name}
                            </button>
                            {/* On a phone, where every group is open */}
                            <h2>{name}</h2>
                            <ul id={id} hidden={name !== group}>
                                {pages.map(({ title, to }) => (
                                    <li key={to}>
                                        <NavLink to={to} onClick={close}>
                                            {title}
                                        </NavLink>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    );
                })}
                <div className={style.last}>
                    <NavLink to='/settings' onClick={close}>
                        Settings
                    </NavLink>
                    <button onClick={handleLogout}>Log out</button>
                </div>
            </nav>
        </aside>
    );
}
