import './VisualizationList.css';
import { KeyboardEvent, useState } from 'react';
import { PiListMagnifyingGlass } from 'react-icons/pi';
import { Visualization } from './Visualization';
import { CoverItem } from '../ui/cover-item/CoverItem';
import { Input } from '../ui/input/TextInput';
import { CollapsibleMenubarItem } from '../ui/menubar/CollapsibleMenubarItem';

interface VisualizationListProps {
  visualizations: Visualization[];
  selectedId?: string;
  onSelect: (id: string) => void;
  onActiveChange?: (isActive: boolean) => void;
}

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

export const VisualizationList = ({ visualizations, selectedId, onSelect, onActiveChange }: VisualizationListProps) => {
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
    <CollapsibleMenubarItem
      icon={PiListMagnifyingGlass}
      onActiveChange={onActiveChange}
      header={
        <Input
          className="visualization-list-search"
          value={query}
          onChange={event => setQuery(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Search covers..."
          aria-label="Search covers"
        />
      }
    >
      <div className="visualization-list">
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
    </CollapsibleMenubarItem>
  );
};
