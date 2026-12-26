import style from './App.module.scss';
import { Router } from './routes/Router';
import { usePageLayout } from './hooks/usePageLayout';

function App() {
    const { layout } = usePageLayout();
    return (
        <div className={layout === 'commonLayout' ? style.defaultLayout : style.app}>
            <Router />
        </div>
    );
}

export default App;
