import { Routes, Route, Navigate } from 'react-router-dom';
import { WebLayout } from '../components/ProtectedLayout/WebLayout';
import { ProtectedLayout } from '../components/ProtectedLayout/ProtectedLayout';
import { SettingsBlock } from '../elements/Settings/SettingsBlock';
import { SettingsMain } from '../elements/Settings/SettingsMain';
import { DashboardLayoutPage } from '../pages/DashboardLayoutPage';
import { JournalPage } from '../pages/JournalPage/JournalPage';
import { LandingPage } from '../pages/LandingPage/LandingPage';
import { LessonPage } from '../pages/LessonPage/LessonPage';
import { LoginPage } from '../pages/LoginPage';
import { MetricsPage } from '../pages/Metrics/MetricsPage';
import { NotificationsPage } from '../pages/NotificationsPage/NotificationsPage';
import { ProjectsPage } from '../pages/ProjectsPage/ProjectsPage';
import { RegisterPage } from '../pages/RegisterPage';
import { RoutinesPage } from '../pages/RoutinesPage/RoutinesPage';
import { SettingsPage } from '../pages/SettingsPage/SettingsPage';
import { TasksPage } from '../pages/TasksPage';
import { ListsPage } from '../pages/ListsPage/ListsPage';
import { GoalsPage } from '../pages/GoalsPage/GoalsPage';
import { ConnectCalendarPage } from '../pages/ConnectCalendarPage/ConnectCalendarPage';
import { ConnectClaudePage } from '../pages/ConnectClaudePage/ConnectClaudePage';
import { ConnectWizardPage } from '../pages/ConnectWizardPage/ConnectWizardPage';
import { InboxPage } from '../pages/InboxPage/InboxPage';
import { StudyPage } from '../pages/StudyPage/StudyPage';
import { TeamPage } from '../pages/TeamPage/TeamPage';
import { TodayPage } from '../pages/TodayPage/TodayPage';
import { TracksPage } from '../pages/TracksPage/TracksPage';
import { VisitPage } from '../pages/VisitPage/VisitPage';
import { WorldPage } from '../pages/WorldPage/WorldPage';
import { SettingsTimer } from '../elements/Settings/SettingsTimer';

export function Router() {
    return (
        <Routes>
            <Route path='/'>
                <Route path='' element={<Navigate to='/today' />} />
                <Route
                    path='login'
                    element={
                        <WebLayout>
                            <LoginPage />
                        </WebLayout>
                    }
                />
                <Route
                    path='register'
                    element={
                        <WebLayout>
                            <RegisterPage />
                        </WebLayout>
                    }
                />
                <Route
                    path='today'
                    element={
                        <ProtectedLayout>
                            <TodayPage />
                        </ProtectedLayout>
                    }
                />
                <Route
                    path='today/yesterday'
                    element={
                        <ProtectedLayout>
                            <TodayPage yesterday />
                        </ProtectedLayout>
                    }
                />
                <Route
                    path='projects'
                    element={
                        <ProtectedLayout>
                            <ProjectsPage />
                        </ProtectedLayout>
                    }
                />
                <Route
                    path='routines'
                    element={
                        <ProtectedLayout>
                            <RoutinesPage />
                        </ProtectedLayout>
                    }
                />
                <Route
                    path='lists'
                    element={
                        <ProtectedLayout>
                            <ListsPage />
                        </ProtectedLayout>
                    }
                />
                <Route
                    path='goals'
                    element={
                        <ProtectedLayout>
                            <GoalsPage />
                        </ProtectedLayout>
                    }
                />
                <Route
                    path='inbox'
                    element={
                        <ProtectedLayout>
                            <InboxPage />
                        </ProtectedLayout>
                    }
                />
                <Route
                    path='tracks'
                    element={
                        <ProtectedLayout>
                            <TracksPage />
                        </ProtectedLayout>
                    }
                />
                <Route
                    path='study'
                    element={
                        <ProtectedLayout>
                            <StudyPage />
                        </ProtectedLayout>
                    }
                />
                <Route
                    path='study/:lessonId'
                    element={
                        <ProtectedLayout>
                            <LessonPage />
                        </ProtectedLayout>
                    }
                />
                <Route
                    path='team'
                    element={
                        <ProtectedLayout>
                            <TeamPage />
                        </ProtectedLayout>
                    }
                />
                <Route
                    path='world'
                    element={
                        <ProtectedLayout>
                            <WorldPage />
                        </ProtectedLayout>
                    }
                />
                <Route
                    path='world/visit'
                    element={
                        <ProtectedLayout>
                            <VisitPage />
                        </ProtectedLayout>
                    }
                />
                <Route
                    path='tasks'
                    element={
                        <ProtectedLayout>
                            <TasksPage />
                        </ProtectedLayout>
                    }
                />
                <Route
                    path='connect'
                    element={
                        <ProtectedLayout comeBack>
                            <ConnectWizardPage />
                        </ProtectedLayout>
                    }
                />
                <Route
                    path='connect-claude'
                    element={
                        <ProtectedLayout comeBack>
                            <ConnectClaudePage />
                        </ProtectedLayout>
                    }
                />
                <Route
                    path='connect-calendar'
                    element={
                        <ProtectedLayout comeBack>
                            <ConnectCalendarPage />
                        </ProtectedLayout>
                    }
                />
                <Route
                    path='notifications'
                    element={
                        <ProtectedLayout comeBack>
                            <NotificationsPage />
                        </ProtectedLayout>
                    }
                />
                <Route path='quotes' element={<LandingPage block={false} />} />
                <Route path='block'>
                    <Route path=''
                        element={
                            <ProtectedLayout>
                                <LandingPage block={true} />
                            </ProtectedLayout>
                        }
                    />
                    <Route path=':siteId'
                        element={
                            <ProtectedLayout>
                                <LandingPage block={true} />
                            </ProtectedLayout>
                        }
                    />
                </Route>

                <Route
                    path='journal'
                    element={
                        <ProtectedLayout>
                            <JournalPage />
                        </ProtectedLayout>
                    }
                />
                <Route
                    path='metrics'
                    element={
                        <ProtectedLayout>
                            <MetricsPage />
                        </ProtectedLayout>
                    }
                />
                <Route
                    path='settings'
                    element={
                        <ProtectedLayout>
                            <SettingsPage />
                        </ProtectedLayout>
                    }
                >
                    <Route path='' element={<SettingsMain />} />
                    <Route path='blocked-sites' element={<SettingsBlock />} />
                    <Route path='timer' element={<SettingsTimer />} />
                </Route>
                <Route
                    path='note'
                    element={
                        <ProtectedLayout>
                            <DashboardLayoutPage>
                                <h1>note</h1>
                            </DashboardLayoutPage>
                        </ProtectedLayout>
                    }
                />
                <Route path='*' element={<h1>not found</h1>} />
            </Route>
        </Routes>
    );
}
