import './NowPlaying.css';
import { MusicLoader } from '../../ui/music-loader/MusicLoader';

interface NowPlayingProps {
  title?: string;
  subtitle?: string;
  isLoading?: boolean;
}

export const NowPlaying = ({ title, subtitle, isLoading = false }: NowPlayingProps) => (
  <div className="now-playing">
    {isLoading ? (
      <MusicLoader />
    ) : (
      <>
        <div className="now-playing-title">{title}</div>
        {subtitle && <div className="now-playing-subtitle">{subtitle}</div>}
      </>
    )}
  </div>
);
