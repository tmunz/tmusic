import { Visualization } from '../visualizations/Visualization';

export type Cover = Visualization & { year: number };

export interface Group {
  name: string;
  covers: Cover[];
}

/** The music directions the genres belong to; those with as many covers keep this order. */
export const DIRECTIONS: { name: string; genres: string[] }[] = [
  {
    name: 'Rock & Pop',
    genres: [
      'Rock',
      'Progressive Rock',
      'Psychedelic Rock',
      'Psychedelic Pop',
      'Art Rock',
      'Experimental Rock',
      'Hard Rock',
      'Glam Rock',
      'Post-Rock',
      'Mod Revival',
      'Pop',
      'Dance-Pop',
      'Pop Rock',
      'New Wave',
      'Synth-Pop',
      'Electropop'
    ],
  },
  { name: 'Punk & Post-Punk', genres: ['Punk Rock', 'Post-Punk'] },
  {
    name: 'Indie & Alternative',
    genres: ['Indie Rock', 'Indie Pop', 'Alternative Rock', 'Grunge', 'Madchester', 'Neo-Psychedelia'],
  },
  { name: 'Metal', genres: ['Metal', 'Heavy Metal', 'Rap Metal'] },
  { name: 'Electronic', genres: ['Electronic', 'Ambient', 'IDM', 'Trip-Hop'] },
  { name: 'Dance & Club', genres: ['Italo Dance', 'Disco', 'House', 'Techno', 'Trance'] },
  { name: 'Hip-Hop', genres: ['Hip-Hop'] },
  { name: 'Soul, Funk & R&B', genres: ['Soul', 'Funk', 'R&B'] },
  { name: 'Jazz', genres: ['Jazz'] },
  { name: 'Blues', genres: ['Blues'] },
  { name: 'Folk & Country', genres: ['Folk', 'Country'] },
  { name: 'Reggae', genres: ['Reggae', 'Dub'] },
  { name: 'Classical', genres: ['Classical', 'Neoclassical'] },
  { name: 'World & Latin', genres: ['World', 'Latin'] },
];
const OTHER = 'Other';
const FIRST_DECADE = 1950;

const groupBy = (covers: Cover[], names: string[], nameOf: (cover: Cover) => string): Group[] =>
  names.map(name => ({ name, covers: covers.filter(cover => nameOf(cover) === name) }));

const largestFirst = (groups: Group[]) => [...groups].sort((a, b) => b.covers.length - a.covers.length);

const byGenre = (covers: Cover[]) => {
  const directionOf = ({ genre = '' }: Cover) => DIRECTIONS.find(({ genres }) => genres.includes(genre))?.name ?? OTHER;
  const names = DIRECTIONS.map(({ name }) => name);
  return largestFirst(
    groupBy(covers, covers.some(cover => directionOf(cover) === OTHER) ? [...names, OTHER] : names, directionOf)
  );
};

const byYear = (covers: Cover[]) => {
  const decadeOf = (year: number) => Math.floor(year / 10) * 10;
  const years = covers.map(({ year }) => year);
  const first = Math.min(FIRST_DECADE, ...years.map(decadeOf));
  const last = decadeOf(Math.max(new Date().getFullYear(), ...years));
  const names = Array.from({ length: (last - first) / 10 + 1 }, (_, i) => `${first + i * 10}s`);
  return groupBy(covers, names, ({ year }) => `${decadeOf(year)}s`);
};

const byNationality = (covers: Cover[]) => {
  const nationalityOf = ({ nationality = OTHER }: Cover) => nationality;
  return largestFirst(groupBy(covers, [...new Set(covers.map(nationalityOf))].sort(), nationalityOf));
};

/** What the covers can be grouped by. */
export const DIMENSIONS = { genre: byGenre, year: byYear, nationality: byNationality };

export type Dimension = keyof typeof DIMENSIONS;
