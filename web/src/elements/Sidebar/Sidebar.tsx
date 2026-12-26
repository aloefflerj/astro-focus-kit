import { NavLink, useNavigate } from 'react-router-dom';
import { Option } from './Option';
import { Card } from '../../components/Card/Card'

import characterImg from '../../assets/img/wizard.png';
import logoCard from '../../assets/img/star.svg';
import style from './Sidebar.module.scss';
import { useContext } from 'react';
import { AuthContext } from '../../contexts/AuthProvider';

export function Sidebar() {
  const auth = useContext(AuthContext);
  const navigate = useNavigate();

  const handleLogout = async () => {
    auth.logout();
    navigate('/login');
  }
  
  return (
    <aside className={style.sidebar}>
      <ul>
        <div className={style.sidebarChunk}>
          <li className={style.wideOnly}>
            <NavLink to='/' end>
              <Card type='logo'>
                <img src={logoCard} alt='astro-focus-kit-logo' />
                <h1>ASTRO FOCUS KIT</h1>
                <img src={logoCard} alt='astro-focus-kit-logo' />
              </Card>
            </NavLink>
          </li>
          <li className={style.wideOnly}>
            <NavLink to='/quotes'>
              <Card type='planetOption'>
                <img src={characterImg} alt='character-img' />
              </Card>
            </NavLink>
          </li>
          <li>
            <NavLink to='/today'>
              <Option title='TODAY' />
            </NavLink>
          </li>
          <li>
            <NavLink to='/inbox'>
              <Option title='INBOX' />
            </NavLink>
          </li>
          <li>
            <NavLink to='/tasks'>
              <Option title='WEEK' />
            </NavLink>
          </li>
          <li>
            <NavLink to='/projects'>
              <Option title='PROJECTS' />
            </NavLink>
          </li>
          <li>
            <NavLink to='/routines'>
              <Option title='ROUTINES' />
            </NavLink>
          </li>
          <li>
            <NavLink to='/tracks'>
              <Option title='TRACKS' />
            </NavLink>
          </li>
          <li>
            <NavLink to='/goals'>
              <Option title='GOALS' />
            </NavLink>
          </li>
          <li>
            <NavLink to='/lists'>
              <Option title='LISTS' />
            </NavLink>
          </li>
          <li>
            <NavLink to='/journal'>
              <Option title='JOURNAL' />
            </NavLink>
          </li>
          <li>
            <NavLink to='/metrics' className='someClass'>
              <Option title='METRICS' />
            </NavLink>
          </li>
        </div>
        <div className={style.sidebarChunk}>
          <li>
            <NavLink to='/settings' >
              <Option title='SETTINGS' />
            </NavLink>
          </li>
          <li>
            <a onClick={handleLogout} id="astro-focus-kit-logout-button" >
              <Option type='small' title='LOGOUT' />
            </a>
          </li>
        </div>
      </ul>
    </aside>
  );
}
