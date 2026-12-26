import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { VisualizationList } from './VisualizationList';
import { Visualization } from './Visualization';

const visualizations = [
  { id: 'novo-piano', title: 'Novö Piano', artist: 'Maxence Cyrin', imgSrc: 'novo.jpg' },
  { id: 'violator', title: 'Violator', artist: 'Depeche Mode', year: 1990, imgSrc: 'violator.jpg' },
  {
    id: 'music-for-the-masses',
    title: 'Music for the Masses',
    artist: 'Depeche Mode',
    year: 1987,
    imgSrc: 'masses.jpg',
  },
] as Visualization[];

describe('VisualizationList', () => {
  const onSelect = jest.fn();
  const search = (value: string) => fireEvent.change(screen.getByRole('textbox'), { target: { value } });
  const names = () => screen.queryAllByRole('listitem').map(item => item.textContent);

  beforeEach(() => {
    onSelect.mockClear();
    render(
      <MemoryRouter>
        <VisualizationList visualizations={visualizations} selectedId="violator" onSelect={onSelect} />
      </MemoryRouter>
    );
  });

  it('lists all covers with title, artist, year and image, and hands over what is chosen', () => {
    expect(names()).toEqual([
      'Novö PianoMaxence Cyrin',
      'ViolatorDepeche Mode · 1990',
      'Music for the MassesDepeche Mode · 1987',
    ]);
    const violator = screen.getByRole('button', { name: /Violator/ });
    expect(violator).toHaveAttribute('aria-pressed', 'true');
    expect(violator.querySelector('img')).toHaveAttribute('src', 'violator.jpg');

    fireEvent.click(screen.getByRole('button', { name: /Novö/ }));
    expect(onSelect).toHaveBeenCalledWith('novo-piano');
  });

  it('finds by title, artist and year, in any order, case and without accents', () => {
    search('depeche');
    expect(names()).toHaveLength(2);
    search('MODE masses');
    expect(names()).toEqual(['Music for the MassesDepeche Mode · 1987']);
    search('depeche 1990');
    expect(names()).toEqual(['ViolatorDepeche Mode · 1990']);
    search('novo');
    expect(names()).toEqual(['Novö PianoMaxence Cyrin']);
    search('xyz');
    expect(names()).toEqual([]);
    expect(screen.getByText('Nothing found.')).toBeInTheDocument();
  });

  it('links to the analysis of the collection at the end of the list', () => {
    const link = screen.getByRole('link', { name: /Analysis/ });
    expect(link).toHaveAttribute('href', '/_/analysis');
    expect(link).toHaveAttribute('target', '_blank');
    search('xyz');
    expect(screen.getByRole('link', { name: /Analysis/ })).toBeInTheDocument();
  });

  it('keeps what is typed from the visualizations', () => {
    const onKeyDown = jest.fn();
    window.addEventListener('keydown', onKeyDown);
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'w' });
    window.removeEventListener('keydown', onKeyDown);
    expect(onKeyDown).not.toHaveBeenCalled();
  });
});
