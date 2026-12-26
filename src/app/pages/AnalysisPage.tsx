import './AnalysisPage.css';
import { useState } from 'react';
import visualizations from '../visualizations';
import { Cover, Dimension, DIMENSIONS } from './pivot';

const covers = visualizations
  .filter((visualization): visualization is Cover => visualization.year !== undefined)
  .sort((a, b) => a.year - b.year);

const label = ({ title, artist, year }: Cover) => `${title} – ${artist}, ${year}`;

interface DimensionSelectProps {
  name: string;
  value: Dimension;
  onChange: (dimension: Dimension) => void;
}

const DimensionSelect = ({ name, value, onChange }: DimensionSelectProps) => (
  <select aria-label={name} value={value} onChange={event => onChange(event.target.value as Dimension)}>
    {Object.keys(DIMENSIONS).map(dimension => (
      <option key={dimension}>{dimension}</option>
    ))}
  </select>
);

/** The years of a decade, with a mark for each of their covers. */
const Years = ({ covers }: { covers: Cover[] }) => (
  <div className="analysis-years" aria-hidden>
    {Array.from({ length: 10 }, (_, i) => (
      <div key={i}>
        {covers
          .filter(({ year }) => year % 10 === i)
          .map(cover => (
            <span key={cover.id} title={label(cover)} />
          ))}
      </div>
    ))}
  </div>
);

/** The covers as a pivot table of two of their dimensions. */
export const AnalysisPage = () => {
  const [{ columns, rows }, setAxes] = useState<Record<'columns' | 'rows', Dimension>>({
    columns: 'year',
    rows: 'genre',
  });
  const columnGroups = DIMENSIONS[columns](covers);
  const rowGroups = DIMENSIONS[rows](covers);

  // the dimension of the other axis changes places with the one that is replaced
  const selectColumns = (dimension: Dimension) =>
    setAxes({ columns: dimension, rows: dimension === rows ? columns : rows });
  const selectRows = (dimension: Dimension) =>
    setAxes({ columns: dimension === columns ? rows : columns, rows: dimension });

  return (
    <main className="analysis-page">
      <h1>
        {covers.length} covers by <DimensionSelect name="Columns" value={columns} onChange={selectColumns} /> and{' '}
        <DimensionSelect name="Rows" value={rows} onChange={selectRows} />
      </h1>
      <table>
        <thead>
          <tr>
            <td />
            {columnGroups.map(column => (
              <th key={column.name} scope="col">
                {columns === 'year' && <Years covers={column.covers} />}
                {column.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rowGroups.map(row => (
            <tr key={row.name} className={row.covers.length === 0 ? 'analysis-empty' : undefined}>
              <th scope="row">
                <div>
                  {row.name}
                  <small>{row.covers.length}</small>
                </div>
              </th>
              {columnGroups.map(column => (
                <td key={column.name}>
                  <div className="analysis-covers">
                    {row.covers
                      .filter(cover => column.covers.includes(cover))
                      .map(cover => (
                        <img key={cover.id} src={cover.imgSrc} alt={label(cover)} title={label(cover)} />
                      ))}
                  </div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td />
            {columnGroups.map(column => (
              <td key={column.name}>{column.covers.length}</td>
            ))}
          </tr>
        </tfoot>
      </table>
    </main>
  );
};
