import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { AppRoutes } from './AppRoutes';
import { AppStateProvider } from './AppContext';

const Path = () => <output>{useLocation().pathname}</output>;

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppStateProvider>
        <AppRoutes />
      </AppStateProvider>
      <Path />
    </MemoryRouter>
  ).container;

describe('AppRoutes', () => {
  beforeEach(() => localStorage.clear());

  it('shows the analysis without the visualizations', () => {
    const container = open('/_/analysis');
    expect(screen.getByRole('status')).toHaveTextContent('/_/analysis');
    expect(container.querySelector('.analysis-page table')).toBeInTheDocument();
    expect(container.querySelector('.tmusic')).not.toBeInTheDocument();
    expect(localStorage.getItem('visualizationId')).toBeNull();
  });

  it('shows a visualization for every other path', () => {
    const container = open('/violator');
    expect(screen.getByRole('status')).toHaveTextContent('/violator');
    expect(container.querySelector('.tmusic')).toBeInTheDocument();
    expect(container.querySelector('.analysis-page')).not.toBeInTheDocument();
  });

  it.each(['/_', '/_/unknown'])('goes on to the visualizations from %s, where no page is', path => {
    localStorage.setItem('visualizationId', 'violator');
    const container = open(path);
    expect(screen.getByRole('status')).toHaveTextContent('/violator');
    expect(container.querySelector('.tmusic')).toBeInTheDocument();
  });
});
