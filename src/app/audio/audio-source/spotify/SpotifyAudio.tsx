import './SpotifyAudio.css';
import { useState, useEffect, useRef } from 'react';
import { SpotifySearchResult, SpotifyService, SpotifyState } from './SpotifyService';
import { IconButton } from '../../../ui/icon-button/IconButton';
import { IconToggleButton } from '../../../ui/icon-button/IconToggleButton';
import { FaSpotify } from 'react-icons/fa';
import { PiSkipBack, PiSkipForward, PiStop } from 'react-icons/pi';
import { SpotifyPermissionDialog } from './SpotifyPermissionDialog';
import { AudioProps } from '../../AudioProps';
import { NowPlaying } from '../../now-playing/NowPlaying';
import { useSpotifyPlayback } from './SpotifyPlayback';
import { SpotifySearch } from './SpotifySearch';
import { useAppState } from '../../../AppContext';

interface SpotifyAudioProps extends AudioProps {
  onError: (error: string) => void;
  /** told when the cursor comes to the search and when it leaves */
  onSearchFocusChange?: (isFocused: boolean) => void;
}

export const SpotifyAudio = ({ isActive, onStreamCreated, onError, onSearchFocusChange }: SpotifyAudioProps) => {
  const { appState } = useAppState();
  const [spotifyService] = useState<SpotifyService>((): SpotifyService => {
    const service: SpotifyService = new SpotifyService((state: SpotifyState) => setSpotifyState(state));
    console.log('📦 SpotifyAudio: Created SpotifyService instance');
    return service;
  });
  const [spotifyState, setSpotifyState] = useState<SpotifyState>(() => spotifyService.getState());
  const [showDialog, setShowDialog] = useState<boolean>(false);
  // whether something else than the album of the visualization plays, chosen in the search
  const [hasChosen, setHasChosen] = useState<boolean>(false);
  const activeStreams = useRef<{
    systemStream?: MediaStream;
    audioContext?: AudioContext;
  }>({});
  // the album of the visualization that is shown now: it may change while the user is still asked for permission
  const spotifyUri = useRef(appState.visualization?.spotifyUri);
  spotifyUri.current = appState.visualization?.spotifyUri;

  // Log dialog state changes
  useEffect(() => {
    console.log('🎭 Dialog state changed:', showDialog ? 'SHOWING' : 'HIDDEN');
  }, [showDialog]);

  useEffect(() => {
    const checkAuthOnLoad = async () => {
      try {
        console.log('🔍 SpotifyAudio: Checking for auth on component mount...');
        const wasAuthenticating = await spotifyService.checkForAuthOnLoad();
        console.log('🔍 SpotifyAudio: checkForAuthOnLoad returned:', wasAuthenticating);
        if (wasAuthenticating) {
          // User just completed authentication, show the dialog to start playback
          console.log('🎵 User authenticated, showing permission dialog');
          // meanwhile, the player can already connect
          spotifyService.prepare();
          setShowDialog(true);
        } else {
          console.log('ℹ️  No authentication detected, dialog will not show');
        }
      } catch (error) {
        console.error('❌ Error checking Spotify authentication:', error);
        onError('Failed to check Spotify authentication: ' + (error as Error).message);
      }
    };
    checkAuthOnLoad();
  }, []);

  useEffect(() => {
    if (spotifyState.error) {
      onError(spotifyState.error);
    }
  }, [spotifyState.error, onError]);

  // Spotify is in use (isActive) from the moment its sound is captured, also while nothing plays.
  useEffect(() => {
    if (isActive) {
      return;
    }
    setHasChosen(false);
    // another source has taken over: what is left of this one ends
    if (spotifyState.currentTrack || activeStreams.current.systemStream) {
      handleSpotifyStop().catch(console.error);
    }
  }, [isActive]);

  useEffect(() => {
    // what was chosen in the search was chosen for the visualization before
    setHasChosen(false);
    // also while an album is still starting: the one that is wanted now takes its place
    if (!isActive && !spotifyService.isPlaybackWanted()) {
      return;
    }
    if (appState.visualization?.spotifyUri) {
      spotifyService.playAlbumAndGetCurrentTrack(appState.visualization.spotifyUri).catch((error: unknown) => {
        onError('Failed to switch album: ' + (error as Error).message);
      });
    } else {
      // a visualization without an album of its own: silence, until the user has chosen what is to play
      spotifyService.stopPlayback().catch(console.error);
    }
  }, [appState.visualization?.spotifyUri]);

  // that Spotify is in use is made known to the visualizations, along with what plays
  useEffect(() => {
    useSpotifyPlayback.setState({ playback: isActive ? { track: spotifyState.currentTrack } : null });
  }, [isActive, spotifyState.currentTrack]);

  useEffect(() => {
    return () => useSpotifyPlayback.setState({ playback: null });
  }, []);

  const handleSpotifyLogin = async () => {
    console.log('🎵 Spotify button clicked');
    try {
      const authenticated = await spotifyService.authenticate();
      console.log('🔐 Authentication result:', authenticated);
      if (authenticated) {
        // User is authenticated (either just now or has existing token)
        // Always show the dialog to get screen share permission
        console.log('✅ User authenticated, showing permission dialog');
        // meanwhile, the player can already connect
        spotifyService.prepare();
        setShowDialog(true);
      }
    } catch (error) {
      console.error('❌ Spotify login failed:', error);
      onError('Spotify login failed: ' + (error as Error).message);
    }
  };

  const handleDialogConfirm = async () => {
    console.log('✅ User confirmed permission dialog, starting screen capture...');
    setShowDialog(false);
    // browsers only let the player start sound after a click like this one
    spotifyService.activate();
    try {
      if (!(await startScreenCapture())) {
        return;
      }
      if (spotifyUri.current) {
        console.log('✅ Screen capture successful, starting playback...');
        await spotifyService.playAlbumAndGetCurrentTrack(spotifyUri.current);
      } else {
        // a visualization without an album of its own: the user chooses what is to play
        spotifyService.standBy();
      }
    } catch (error) {
      console.error('❌ Error in handleDialogConfirm:', error);
      onError('Failed to start Spotify recording: ' + (error as Error).message);
    }
  };

  const handleDialogCancel = () => {
    console.log('❌ User cancelled permission dialog');
    setShowDialog(false);
    // Clear the authentication flag since user cancelled
    localStorage.removeItem('spotify_just_authenticated');
    console.log('🧹 Cleared spotify_just_authenticated flag after user cancellation');
    onError('Screen sharing is required to capture Spotify audio. Please try again when ready.');
  };

  // Resolves with whether the audio is captured now. Nothing is to be played otherwise.
  const startScreenCapture = async (): Promise<boolean> => {
    let systemStream: MediaStream | undefined;
    try {
      console.log('Attempting to capture system audio...');

      try {
        systemStream = await (navigator.mediaDevices as any).getDisplayMedia({
          video: {
            width: { ideal: 640, max: 1280 },
            height: { ideal: 480, max: 720 },
            frameRate: { ideal: 5, max: 10 },
          },
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
            sampleRate: 44100,
          },
          preferCurrentTab: true,
        });
      } catch (videoError) {
        systemStream = await (navigator.mediaDevices as any).getDisplayMedia({
          audio: true,
          video: {
            width: 320,
            height: 240,
            frameRate: 1,
          },
        });
      }

      const sharedStream = systemStream as MediaStream;
      const audioTracks = sharedStream.getAudioTracks();
      if (audioTracks.length === 0) {
        throw new Error('No audio track found. Please make sure to check "Share audio" when sharing your screen.');
      }

      const audioContext = new AudioContext();
      const systemSource = audioContext.createMediaStreamSource(sharedStream);
      const destination = audioContext.createMediaStreamDestination();

      systemSource.connect(destination);

      const capturedStream = destination.stream;

      activeStreams.current = {
        systemStream: sharedStream,
        audioContext,
      };
      // the user can end the sharing in the browser at any time: then there is nothing left to play for
      audioTracks[0].addEventListener('ended', () => {
        if (activeStreams.current.systemStream === sharedStream) {
          stop.current().catch(console.error);
        }
      });

      onStreamCreated?.(capturedStream);

      console.log('✓ System audio captured successfully');
      return true;
    } catch (e) {
      let errorMessage = 'System audio capture failed.';
      if (e instanceof Error) {
        if (e.message.includes('audio track')) {
          errorMessage =
            '⚠️ No audio shared! Please try again and make sure to check "Share audio" in the screen share dialog.';
        } else if (e.name === 'NotAllowedError') {
          errorMessage = '⚠️ Screen sharing denied. Please try again and allow screen sharing with audio.';
        } else if (e.message.includes('Timeout')) {
          errorMessage =
            '⏱️ Screen sharing timed out. Try again and share a specific browser tab instead of the entire screen.';
        } else {
          errorMessage = `System audio error: ${e.message}`;
        }
      }

      onError(errorMessage);

      // what has been shared without audio is of no use: end the sharing
      systemStream?.getTracks().forEach(track => track.stop());
      await spotifyService.stopPlayback();
      return false;
    }
  };

  const handleSpotifyStop = async () => {
    try {
      const { systemStream, audioContext } = activeStreams.current;
      activeStreams.current = {};

      await spotifyService.stopPlayback();

      if (systemStream) {
        systemStream.getTracks().forEach(track => track.stop());
      }

      if (audioContext && audioContext.state !== 'closed') {
        await audioContext.close();
      }

      onStreamCreated?.(null);

      console.log('Spotify stopped successfully');
    } catch (error) {
      onError('Failed to stop Spotify: ' + (error as Error).message);
    }
  };

  // for what happens later (the sharing ends): always the handler of the latest rendering
  const stop = useRef(handleSpotifyStop);
  stop.current = handleSpotifyStop;

  const handleChoose = (result: SpotifySearchResult) => {
    setHasChosen(true);
    spotifyService.playAlbumAndGetCurrentTrack(result.albumUri, result.trackUri).catch((error: unknown) => {
      onError('Failed to play what was found: ' + (error as Error).message);
    });
  };

  // back to the album of the visualization, or to silence if it has none
  const handleReset = () => {
    setHasChosen(false);
    if (spotifyUri.current) {
      spotifyService.playAlbumAndGetCurrentTrack(spotifyUri.current).catch((error: unknown) => {
        onError('Failed to switch album: ' + (error as Error).message);
      });
    } else {
      spotifyService.stopPlayback().catch(console.error);
    }
  };

  const getButtonTitle = () => {
    if (spotifyState.currentTrack) {
      return spotifyService.getCurrentTrackDisplay();
    }
    if (isActive) {
      return 'Stop Spotify';
    }
    return 'Play Spotify (Will ask for screen sharing to capture audio)';
  };

  return (
    <>
      <div className={`spotify-audio ${isActive && !spotifyState.currentTrack ? 'spotify-audio-standby' : ''}`}>
        {isActive && (
          <div className="spotify-track-controls">
            <SpotifySearch
              search={query => spotifyService.search(query)}
              onChoose={handleChoose}
              onReset={hasChosen ? handleReset : undefined}
              onFocusChange={onSearchFocusChange}
            />
            {spotifyState.currentTrack && (
              <>
                <IconButton onClick={() => spotifyService.previousTrack()} title="Previous track">
                  <PiSkipBack size={36} />
                </IconButton>
                <IconButton onClick={() => spotifyService.nextTrack()} title="Next track">
                  <PiSkipForward size={36} />
                </IconButton>
              </>
            )}
          </div>
        )}
        <IconToggleButton
          activeIcon={PiStop}
          inactiveIcon={FaSpotify}
          isActive={isActive}
          onClick={isActive ? handleSpotifyStop : handleSpotifyLogin}
          title={getButtonTitle()}
        />
      </div>

      {isActive && spotifyState.isLoading ? (
        <NowPlaying isLoading />
      ) : (
        spotifyState.currentTrack && (
          <NowPlaying
            title={spotifyState.currentTrack.name}
            subtitle={spotifyState.currentTrack.artists?.map(artist => artist.name).join(', ')}
          />
        )
      )}

      <SpotifyPermissionDialog isOpen={showDialog} onConfirm={handleDialogConfirm} onCancel={handleDialogCancel} />
    </>
  );
};
