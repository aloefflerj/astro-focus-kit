import { MAX_TASKS_A_DAY, nameOfSwamper, SWAMPERS, XP } from '@afk/shared/team';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LevelBar } from '../../components/Team/LevelBar';
import { portraits } from '../../components/Team/portraits';
import { useTeamApi } from '../../services/team/useTeamApi';
import { DashboardLayoutPage } from '../DashboardLayoutPage';
import forms from '../../common/css/forms.module.scss';
import style from '../../components/Team/Team.module.scss';

export function TeamPage() {
    const queryClient = useQueryClient();
    const { getTeam, choosePartner } = useTeamApi();
    const { data: team, isError } = useQuery(['team'], getTeam);
    const choosing = useMutation(choosePartner, {
        onSettled: () => queryClient.invalidateQueries(['team']),
    });

    return (
        <DashboardLayoutPage>
            <div className={forms.page}>
                <h1>Team</h1>
                <p>
                    Your partner gains XP when you finish something: {XP.task} for a
                    task, {XP.routine} for a routine, {XP.track} for the day&apos;s
                    study target and {XP.goal} for a goal. In Study, a lesson or a
                    review gives {XP.lesson} and a whole subject {XP.subject}. The
                    first {MAX_TASKS_A_DAY} tasks of a day count.
                </p>
                {isError && (
                    <p>Could not load your team. Refresh the page to try again.</p>
                )}
                {team === null && <p>Choose your partner to start.</p>}
                {team !== undefined && (
                    <ul className={style.team}>
                        {SWAMPERS.map(swamper => {
                            const chosen = team?.partner === swamper;
                            return (
                                <li
                                    key={swamper}
                                    className={`${forms.panel} ${
                                        chosen ? style.chosen : ''
                                    }`}
                                >
                                    <img src={portraits[swamper]} alt='' />
                                    <LevelBar
                                        swamper={swamper}
                                        earned={team?.xp[swamper] ?? 0}
                                    />
                                    {chosen ? (
                                        <p className={style.yours}>Your partner</p>
                                    ) : (
                                        <button
                                            className={`${forms.button} ${forms.plain}`}
                                            disabled={choosing.isLoading}
                                            onClick={() => choosing.mutate(swamper)}
                                        >
                                            Choose {nameOfSwamper(swamper)}
                                        </button>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>
        </DashboardLayoutPage>
    );
}
