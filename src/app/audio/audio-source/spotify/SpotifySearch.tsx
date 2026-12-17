import './SpotifySearch.css';
import { FocusEvent, useEffect, useRef, useState } from 'react';
import { PiArrowCounterClockwise } from 'react-icons/pi';
import { IconButton } from '../../../ui/icon-button/IconButton';
import { MusicLoader } from '../../../ui/music-loader/MusicLoader';
import { Input } from '../../../ui/input/TextInput';
import { SpotifySearchResult } from './SpotifyService';

// how long nothing may be typed before Spotify is asked
const SEARCH_DELAY = 300;

interface SpotifySearchProps {
  search: (query: string) => Promise<SpotifySearchResult[]>;
  onChoose: (result: SpotifySearchResult) => void;
  /** takes back what was chosen; left out while there is nothing to take back */
  onReset?: () => void;
  /** told when the cursor comes to the search and when it leaves */
  onFocusChange?: (isFocused: boolean) => void;
}

/**
 * A field to find albums and songs on Spotify, for one of them to be chosen. What is found is listed above it.
 */
export const SpotifySearch = ({ search: searchSpotify, onChoose, onReset, onFocusChange }: SpotifySearchProps) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SpotifySearchResult[]>([]);
  const [status, setStatus] = useState<'idle' | 'searching' | 'found' | 'failed'>('idle');
  // what was chosen last: it takes a moment until it plays
  const [chosen, setChosen] = useState<string | null>(null);
  const [isFocused, setFocused] = useState(false);
  // always the search of the latest rendering
  const search = useRef(searchSpotify);
  search.current = searchSpotify;

  useEffect(() => {
    const text = query.trim();
    if (!text) {
      setResults([]);
      setStatus('idle');
      return;
    }

    // what is found for something typed before is of no interest any more
    let isCurrent = true;
    setStatus('searching');
    const timer = setTimeout(() => {
      search
        .current(text)
        .then(found => {
          if (isCurrent) {
            setResults(found);
            setStatus('found');
          }
        })
        .catch(error => {
          console.error('Spotify search failed:', error);
          if (isCurrent) {
            setResults([]);
            setStatus('failed');
          }
        });
    }, SEARCH_DELAY);

    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    if (!isFocused) return;
    onFocusChange?.(true);
    return () => onFocusChange?.(false);
  }, [isFocused, onFocusChange]);

  // the cursor is with the search also while it is on something that was found
  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setFocused(false);
    }
  };

  const keyOf = (result: SpotifySearchResult) => result.trackUri ?? result.albumUri;
  const choose = (result: SpotifySearchResult) => {
    setChosen(keyOf(result));
    onChoose(result);
  };

  // back to the start: nothing searched, nothing chosen
  const canReset = query !== '' || !!onReset;
  const reset = () => {
    setQuery('');
    setChosen(null);
    onReset?.();
  };

  // while something that was found before is shown, it stays until the next is there
  const isSearching = status === 'searching' && results.length === 0;
  const message =
    status === 'failed'
      ? 'The search did not work. Please try again.'
      : status === 'found' && results.length === 0
        ? 'Nothing found.'
        : null;

  return (
    <div className="spotify-search" onFocus={() => setFocused(true)} onBlur={handleBlur}>
      {(isSearching || message || results.length > 0) && (
        <div className="spotify-search-results">
          {isSearching && <MusicLoader className="spotify-search-loader" />}
          {message && <p className="spotify-search-status">{message}</p>}
          {results.length > 0 && (
            <ul>
              {results.map(result => (
                <li key={keyOf(result)}>
                  <button
                    type="button"
                    className={`spotify-search-result ${chosen === keyOf(result) ? 'spotify-search-chosen' : ''}`}
                    onClick={() => choose(result)}
                  >
                    {result.imageUrl ? (
                      <img src={result.imageUrl} alt="" />
                    ) : (
                      <span className="spotify-search-no-cover" />
                    )}
                    <span className="spotify-search-name">{result.name}</span>
                    <span className="spotify-search-details">
                      {result.type === 'album' ? 'Album' : 'Song'}
                      {result.artists && ` · ${result.artists}`}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <Input
        value={query}
        onChange={event => setQuery(event.target.value)}
        onKeyDown={event => event.key === 'Escape' && event.currentTarget.blur()}
        placeholder="Search Spotify..."
        aria-label="Search Spotify"
      />
      {canReset && (
        <IconButton onClick={reset} title="Reset">
          <PiArrowCounterClockwise size={36} />
        </IconButton>
      )}
    </div>
  );
};
