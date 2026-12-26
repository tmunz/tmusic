import { Navigate, Route, Routes } from 'react-router-dom';
import { App } from './App';
import pages, { PAGES_PATH } from './pages';

/** The static pages are below /_/, everything else is a visualization. */
export const AppRoutes = () => (
  <Routes>
    <Route path={PAGES_PATH}>
      {pages.map(({ id, component: PageComponent }) => (
        <Route key={id} path={id} element={<PageComponent />} />
      ))}
      <Route index element={<Navigate to="/" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Route>
    <Route path="*" element={<App />} />
  </Routes>
);
