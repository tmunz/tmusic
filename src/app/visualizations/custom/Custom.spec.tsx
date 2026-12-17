import '@testing-library/jest-dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { SpotifyPlayback, useSpotifyPlayback } from '../../audio/audio-source/spotify/SpotifyPlayback';
import { SampleProvider } from '../../sampleProvider/SampleProvider';
import { CoverMenu } from './cover-menu/CoverMenu';
import { Custom } from './visualization/Custom';
import { COVER_EFFECTS, COVER_SHADERS, CoverEffect } from './visualization/coverShaders';
import { useCustomCover } from './visualization/CustomCoverStore';
import { Rgb } from './visualization/mainColor';

// the shader needs WebGL: what counts here is which image and which shader it is given, and what the shader is told
jest.mock('../../ui/shader-image/ShaderImage', () => ({
  ShaderImage: ({
    imageUrls,
    fragmentShader,
    getUniforms,
  }: {
    imageUrls: Record<string, string>;
    fragmentShader: string;
    getUniforms: () => Record<string, { value: unknown }>;
  }) => {
    const uniforms = getUniforms();
    return (
      <div
        data-testid="cover"
        data-url={imageUrls.image}
        data-shader={fragmentShader}
        data-intensity={String(uniforms.intensity.value)}
      />
    );
  },
}));

// images do not load here: the main color of a cover is given
let mockMainColor: Rgb | null = null;
jest.mock('./visualization/mainColor', () => ({
  ...jest.requireActual('./visualization/mainColor'),
  useMainColor: (url: string | null) => (url ? mockMainColor : null),
}));

const sampleProvider = new SampleProvider(1, 60, new Float32Array(1));
// with sound, for the music to do something to the cover
const playingProvider = new SampleProvider(1, 60, new Float32Array(1));
playingProvider.push(Float32Array.of(0.5));
const canvas = { width: 1000, height: 500 };

// Spotify plays a track of an album with a cover
const playing: SpotifyPlayback = {
  track: {
    name: 'Moonlight Shadow',
    album: {
      images: [
        { url: 'crises-300', width: 300 },
        { url: 'crises-640', width: 640 },
      ],
    },
  },
};

const chooseFile = (container: HTMLElement, name: string, type = 'image/png') => {
  const input = container.querySelector('input[type=file]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [new File(['cover'], name, { type })] } });
};

let uploads: number;

beforeEach(() => {
  uploads = 0;
  mockMainColor = null;
  URL.createObjectURL = jest.fn(() => `blob:cover-${++uploads}`);
  URL.revokeObjectURL = jest.fn();
  useSpotifyPlayback.setState({ playback: null });
  useCustomCover.setState({ uploaded: null });
});

describe('Custom', () => {
  it('asks for a cover image as long as there is none', () => {
    render(<Custom sampleProvider={sampleProvider} canvas={canvas} />);

    expect(screen.getByRole('button', { name: 'Upload cover image' })).toHaveClass('custom-upload');
    expect(screen.queryByTestId('cover')).toBeNull();
  });

  it('shows the image that was uploaded', () => {
    const { container } = render(<Custom sampleProvider={sampleProvider} canvas={canvas} />);

    chooseFile(container, 'notes.txt', 'text/plain');
    expect(screen.queryByTestId('cover')).toBeNull();

    chooseFile(container, 'cover.png');
    expect(screen.getByTestId('cover')).toHaveAttribute('data-url', 'blob:cover-1');
    expect(screen.queryByRole('button', { name: 'Upload cover image' })).toBeNull();
  });

  it('takes the cover from Spotify while Spotify plays', () => {
    // in use, but nothing has been chosen yet
    useSpotifyPlayback.setState({ playback: { track: null } });
    render(<Custom sampleProvider={sampleProvider} canvas={canvas} />);
    expect(screen.getByRole('button', { name: 'Upload cover image' })).toBeInTheDocument();

    act(() => useSpotifyPlayback.setState({ playback: playing }));
    expect(screen.getByTestId('cover')).toHaveAttribute('data-url', 'crises-640');
    expect(screen.queryByRole('button', { name: 'Upload cover image' })).toBeNull();

    // a track that does not say which album it is from
    act(() => useSpotifyPlayback.setState({ playback: { track: { name: 'Spotify' } } }));
    expect(screen.queryByTestId('cover')).toBeNull();
  });

  it('puts an image that is uploaded in the place of the cover of Spotify', () => {
    useSpotifyPlayback.setState({ playback: playing });
    render(<Custom sampleProvider={sampleProvider} canvas={canvas} />);
    expect(screen.getByTestId('cover')).toHaveAttribute('data-url', 'crises-640');

    act(() => useCustomCover.getState().upload(new File(['cover'], 'cover.png', { type: 'image/png' })));
    expect(screen.getByTestId('cover')).toHaveAttribute('data-url', 'blob:cover-1');

    // also when Spotify goes on to something else
    act(() =>
      useSpotifyPlayback.setState({ playback: { track: { name: 'Other', album: { images: [{ url: 'other-640' }] } } } })
    );
    expect(screen.getByTestId('cover')).toHaveAttribute('data-url', 'blob:cover-1');

    // without it again, the cover is the one of Spotify
    act(() => useCustomCover.getState().reset());
    expect(screen.getByTestId('cover')).toHaveAttribute('data-url', 'other-640');
  });

  it('puts the cover on the background that is chosen', () => {
    mockMainColor = [200, 30, 40];
    useSpotifyPlayback.setState({ playback: playing });
    const { container, rerender } = render(<Custom sampleProvider={sampleProvider} canvas={canvas} />);
    const background = () => container.querySelector('.custom') as HTMLElement;
    // unless something else is chosen, it is the main color of the cover
    expect(background()).toHaveStyle({ backgroundColor: 'rgb(200, 30, 40)' });
    expect(background()).not.toHaveClass('custom-on-light');

    rerender(<Custom sampleProvider={sampleProvider} canvas={canvas} background="black" />);
    expect(background()).toHaveStyle({ backgroundColor: 'rgb(17, 17, 17)' });

    rerender(<Custom sampleProvider={sampleProvider} canvas={canvas} background="grey" />);
    expect(background()).toHaveStyle({ backgroundColor: 'rgb(136, 136, 136)' });

    rerender(<Custom sampleProvider={sampleProvider} canvas={canvas} background="white" />);
    expect(background()).toHaveStyle({ backgroundColor: 'rgb(238, 238, 238)' });
    expect(background()).toHaveClass('custom-on-light');
  });

  it('lets the music do to the cover what the effect says, as much as the intensity says', () => {
    useSpotifyPlayback.setState({ playback: playing });
    const { rerender } = render(<Custom sampleProvider={playingProvider} canvas={canvas} />);
    // unless something else is chosen, it is the first of the effects
    expect(screen.getByTestId('cover')).toHaveAttribute('data-shader', COVER_SHADERS[COVER_EFFECTS[0]]);
    expect(screen.getByTestId('cover')).toHaveAttribute('data-intensity', '0.6');

    rerender(<Custom sampleProvider={playingProvider} canvas={canvas} effect="mosaic" intensity={0.25} />);
    expect(screen.getByTestId('cover')).toHaveAttribute('data-shader', COVER_SHADERS.mosaic);
    expect(screen.getByTestId('cover')).toHaveAttribute('data-intensity', '0.25');

    // an effect that is not known leaves the cover as it is
    rerender(<Custom sampleProvider={playingProvider} canvas={canvas} effect={'sparkle' as CoverEffect} />);
    expect(screen.getByTestId('cover')).toHaveAttribute('data-shader', COVER_SHADERS.none);
  });

  it('leaves the cover as it is while there is no sound', () => {
    useSpotifyPlayback.setState({ playback: playing });
    render(<Custom sampleProvider={sampleProvider} canvas={canvas} intensity={0.8} />);

    expect(screen.getByTestId('cover')).toHaveAttribute('data-intensity', '0');
  });

  it('has no main color without a cover', () => {
    mockMainColor = [200, 30, 40];
    const { container } = render(<Custom sampleProvider={sampleProvider} canvas={canvas} />);

    // black instead
    expect(container.querySelector('.custom')).toHaveStyle({ backgroundColor: 'rgb(17, 17, 17)' });
  });
});

describe('CoverMenu', () => {
  it('offers the upload, and to change the image once there is one', () => {
    const { container } = render(<CoverMenu />);
    expect(screen.queryByRole('button', { name: 'Reset' })).toBeNull();

    chooseFile(container, 'my cover.jpg', 'image/jpeg');

    expect(screen.getByRole('button', { name: 'Change cover image' })).toBeInTheDocument();
    expect(screen.getByText('my cover.jpg')).toBeInTheDocument();
    expect(useCustomCover.getState().uploaded).toEqual({ url: 'blob:cover-1', name: 'my cover.jpg' });
  });

  it('resets to no cover', () => {
    const { container } = render(<CoverMenu />);
    chooseFile(container, 'my cover.jpg', 'image/jpeg');

    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));

    expect(useCustomCover.getState().uploaded).toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:cover-1');
    expect(screen.getByRole('button', { name: 'Upload cover image' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reset' })).toBeNull();
  });
});
