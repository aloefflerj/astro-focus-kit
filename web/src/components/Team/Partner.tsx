import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useTeamApi } from '../../services/team/useTeamApi';
import { LevelBar } from './LevelBar';
import { portraits } from './portraits';
import forms from '../../common/css/forms.module.scss';
import style from './Team.module.scss';

/** The partner on the Today page. */
export function Partner() {
    const { getTeam } = useTeamApi();
    const { data: team } = useQuery(['team'], getTeam);
    if (team === undefined) return null;

    return (
        <Link to='/team' className={`${forms.panel} ${style.partner}`}>
            {team ? (
                <>
                    <img src={portraits[team.partner]} alt='' />
                    <LevelBar
                        swamper={team.partner}
                        earned={team.xp[team.partner] ?? 0}
                    />
                </>
            ) : (
                <p>Choose a partner, who grows with everything you finish</p>
            )}
        </Link>
    );
}
