import '@testing-library/jest-dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { AnalysisPage } from './AnalysisPage';
import visualizations from '../visualizations';

const collection = visualizations.filter(({ id }) => id !== 'custom');

describe('AnalysisPage', () => {
  const select = (name: string) => screen.getByRole('combobox', { name });
  const choose = (name: string, value: string) => fireEvent.change(select(name), { target: { value } });
  const headers = (role: 'columnheader' | 'rowheader') => screen.getAllByRole(role).map(header => header.textContent);

  beforeEach(() => {
    render(<AnalysisPage />);
  });

  it('shows every cover once, by year and genre', () => {
    expect(select('Columns')).toHaveValue('year');
    expect(select('Rows')).toHaveValue('genre');
    expect(headers('columnheader')).toContain('1980s');
    expect(headers('rowheader')).toContain('Jazz0');
    expect(screen.getAllByRole('img')).toHaveLength(collection.length);
    expect(document.querySelectorAll('.analysis-years span')).toHaveLength(collection.length);
    const electronic = screen.getByRole('row', { name: /^Electronic/ });
    expect(within(electronic).getByAltText('TRON – Daft Punk, 2010')).toBeInTheDocument();
  });

  it.each([
    ['Columns', 'nationality', '1980s'],
    ['Rows', 'nationality', 'Jazz0'],
  ])('groups the %s by %s', (name, dimension, replaced) => {
    const role = name === 'Columns' ? 'columnheader' : 'rowheader';
    choose(name, dimension);
    expect(headers(role).some(header => header?.startsWith('British'))).toBe(true);
    expect(headers(role)).not.toContain(replaced);
    expect(screen.getAllByRole('img')).toHaveLength(collection.length);
  });

  it('swaps the dimensions, when one is chosen for both', () => {
    choose('Columns', 'genre');
    expect(select('Columns')).toHaveValue('genre');
    expect(select('Rows')).toHaveValue('year');
    choose('Rows', 'genre');
    expect(select('Columns')).toHaveValue('year');
    expect(select('Rows')).toHaveValue('genre');
  });

  it('highlights the cover of a hovered year mark, and the year mark of a hovered cover', () => {
    const [mark, cover] = screen.getAllByTitle('TRON – Daft Punk, 2010');
    const highlighted = () => Array.from(document.querySelectorAll('.analysis-highlighted'));
    [mark, cover].forEach(element => {
      fireEvent.mouseEnter(element);
      expect(highlighted()).toEqual([mark, cover]);
      fireEvent.mouseLeave(element);
      expect(highlighted()).toEqual([]);
    });
  });

  it('does not name what is missing', () => {
    expect(document.body).not.toHaveTextContent(/without covers/);
  });

  it('knows year, genre and nationality of the whole collection', () => {
    const incomplete = collection.filter(({ year, genre, nationality }) => !year || !genre || !nationality);
    expect(incomplete.map(({ id }) => id)).toEqual([]);
    expect(headers('rowheader').some(header => header?.startsWith('Other'))).toBe(false);
  });
});
