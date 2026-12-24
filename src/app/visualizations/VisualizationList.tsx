import './VisualizationList.css';
import { KeyboardEvent, useState } from 'react';
import { Visualization } from './Visualization';
import { CoverItem } from '../ui/cover-item/CoverItem';
import { Input } from '../ui/input/TextInput';

interface VisualizationListProps {
  visualizations: Visualization[];
  selectedId?: string;
  onSelect: (id: string) => void;
}

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

export const VisualizationList = ({ visualizations, selectedId, onSelect }: VisualizationListProps) => {
  const [query, setQuery] = useState('');

  const words = normalize(query).split(/\s+/).filter(Boolean);
  const found = visualizations.filter(({ id, title, artist }) => {
    const text = normalize(`${title} ${artist} ${id}`);
    return words.every(word => text.includes(word));
  });

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    event.stopPropagation();
    if (event.key === 'Escape') event.currentTarget.blur();
  };

  return (
    <div className="visualization-list">
      <Input
        value={query}
        onChange={event => setQuery(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Search covers..."
        aria-label="Search covers"
      />
      {found.length > 0 ? (
        <ul>
          {found.map(({ id, title, artist, imgSrc }) => (
            <CoverItem
              key={id}
              imgSrc={imgSrc}
              name={title}
              details={artist}
              isActive={id === selectedId}
              onClick={() => onSelect(id)}
            />
          ))}
        </ul>
      ) : (
        <p>Nothing found.</p>
      )}
    </div>
  );
};
