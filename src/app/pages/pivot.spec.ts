import { Cover, DIMENSIONS, Group } from './pivot';

const cover = (id: string, year: number, genre?: string, nationality?: string) =>
  ({ id, title: id, artist: 'Someone', year, genre, nationality, imgSrc: `${id}.jpg` }) as Cover;

const covers = [
  cover('abbey-road', 1969, 'Rock', 'British'),
  cover('horses', 1975, 'Punk Rock', 'American'),
  cover('blue-monday', 1983, 'Synth-Pop', 'British'),
  cover('violator', 1990, 'Synth-Pop', 'British'),
  cover('nevermind', 1991, 'Grunge', 'American'),
  cover('the-riddle', 1999, 'Italo Dance', 'Italian'),
];

const sizes = (groups: Group[]) => groups.map(({ name, covers }) => `${name} ${covers.length}`);

describe('DIMENSIONS', () => {
  beforeAll(() => jest.useFakeTimers({ now: new Date('2026-06-01') }));
  afterAll(() => jest.useRealTimers());

  it('sorts the genres by their number of covers, those without any last', () => {
    const groups = sizes(DIMENSIONS.genre(covers));
    expect(groups.slice(0, 6)).toEqual([
      'Synth-Pop 2',
      'Rock & Pop 1',
      'Punk & Post-Punk 1',
      'Indie & Alternative 1',
      'Dance & Club 1',
      'Metal 0',
    ]);
    expect(groups).toContain('Jazz 0');
    expect(groups).not.toContain('Other 0');
  });

  it('does not take a film score for electronic, and shows an unknown genre as other', () => {
    const groups = sizes(DIMENSIONS.genre([cover('score', 2010, 'Film Score'), cover('ska', 2001, 'Ska')]));
    expect(groups).toEqual(expect.arrayContaining(['Film Score 1', 'Other 1', 'Electronic 0']));
  });

  it('keeps the decades in order, up to the current one', () => {
    expect(sizes(DIMENSIONS.year(covers))).toEqual([
      '1950s 0',
      '1960s 1',
      '1970s 1',
      '1980s 1',
      '1990s 3',
      '2000s 0',
      '2010s 0',
      '2020s 0',
    ]);
    expect(sizes(DIMENSIONS.year([cover('early', 1938)]))[0]).toBe('1930s 1');
  });

  it('sorts the nationalities by their number of covers', () => {
    expect(sizes(DIMENSIONS.nationality(covers))).toEqual(['British 3', 'American 2', 'Italian 1']);
    expect(sizes(DIMENSIONS.nationality([cover('unknown', 2001)]))).toEqual(['Other 1']);
  });
});
