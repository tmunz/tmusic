import { create } from 'zustand';
import { SpotifyTrack } from './SpotifyService';

/**
 * What the rest of the app, the visualizations above all, gets to know about Spotify.
 * It is there while Spotify is the source of the sound, also when nothing plays (yet).
 */
export interface SpotifyPlayback {
  /** the track that plays, if any */
  track: SpotifyTrack | null;
}

export const useSpotifyPlayback = create<{ playback: SpotifyPlayback | null }>(() => ({ playback: null }));
