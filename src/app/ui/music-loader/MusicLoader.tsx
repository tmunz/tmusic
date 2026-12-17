import './MusicLoader.css';
import { CSSProperties } from 'react';

const BARS = 11;

interface MusicLoaderProps {
  className?: string;
}

export const MusicLoader = ({ className = '' }: MusicLoaderProps) => (
  <span className={`music-loader ${className}`} role="status" aria-label="Loading">
    {Array.from({ length: BARS }, (_, index) => (
      <span key={index} style={{ '--music-loader-bar': index } as CSSProperties} />
    ))}
  </span>
);
