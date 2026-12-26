import { Outlet } from 'react-router-dom';
import { DashboardLayoutPage } from '../DashboardLayoutPage';

import style from './SettingsPage.module.scss';

export function SettingsPage() {
    return (
        <DashboardLayoutPage>
            <div className={style.settingsPage}>
                <Outlet />
            </div>
        </DashboardLayoutPage>
    );
}
