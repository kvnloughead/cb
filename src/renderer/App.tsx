import { Routes, Route } from 'react-router-dom';
import { useEffect } from 'react';

import './assets/css/index.css';
import { useConfig } from './contexts/StoreContext';
import ClipHistoryPage from './pages/ClipHistoryPage';
import SnippetsPage from './pages/SnippetsPage';
import MainLayout from './components/MainLayout/MainLayout';
import Header from './components/Header/Header';
import Footer from './components/Footer/Footer';

export default function App() {
  const configStore = useConfig();
  const theme = configStore.data['theme'];

  useEffect(() => {
    const root = document.documentElement;
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      const isDark =
        theme === 'dark' || (theme === 'system' && prefersDark.matches);

      root.dataset['theme'] = isDark ? 'dark' : '';
    };

    applyTheme();

    if (theme !== 'system') return;

    prefersDark.addEventListener('change', applyTheme);
    return () => prefersDark.removeEventListener('change', applyTheme);
  }, [theme]);

  return (
    <div className="app">
      <Routes>
        <Route
          path="/"
          element={
            <MainLayout
              header={<Header title="Snippets" />}
              main={<SnippetsPage />}
              footer={<Footer />}
            />
          }
        />
        <Route
          path="/clipboard-history"
          element={
            <MainLayout
              header={<Header title="History" />}
              main={<ClipHistoryPage />}
              footer={<Footer />}
            />
          }
        />
      </Routes>
    </div>
  );
}
