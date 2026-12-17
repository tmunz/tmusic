import { useRef } from 'react';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { getChannels, SILENCE } from './channels';

export interface ComputerweltSceneProps {
  width: number;
  height: number;
  sampleProvider: SampleProvider;
  intensity?: number;
}

export const ComputerweltScene = ({ width, height, sampleProvider, intensity = 1 }: ComputerweltSceneProps) => {
  const { current: imageUrls } = useRef({
    // the workstation of the cover on its own, with the corner of its base that the cover cuts off
    image: require('./workstation.png'),
    // what is on its screen: on the left half the first three heads (red, green, blue),
    // on the right half the fourth head, the writing and the screen as a whole
    screen: require('./screen.png'),
  });

  const getUniforms = () => {
    // without sound, the picture is left as it is
    const isActive = sampleProvider.active;
    const { levels, beat } = isActive ? getChannels(sampleProvider.samples) : SILENCE;
    return {
      heads: { value: { x: levels[0], y: levels[1], z: levels[2], w: levels[3] } },
      beat: { value: beat },
      intensity: { value: isActive ? intensity : 0 },
    };
  };

  return (
    <ShaderImage
      imageUrls={imageUrls}
      objectFit="contain"
      width={width}
      height={height}
      getUniforms={getUniforms}
      fragmentShader={`
        precision highp float;

        uniform sampler2D image;
        uniform sampler2D screen;
        // how loud the part of the music of each head is, from the lows (left) to the highs (right): .5 as usual
        uniform vec4 heads;
        uniform float beat;
        uniform float intensity;
        varying vec2 vUv;
        varying vec2 vSize;

        // the height of the picture, in its pixels
        const float HEIGHT = 1200.;

        void main() {
          vec4 color = texture2D(image, vUv);
          vec3 first = texture2D(screen, vec2(vUv.x * .5, vUv.y)).rgb;
          vec3 second = texture2D(screen, vec2(vUv.x * .5 + .5, vUv.y)).rgb;

          // each head as bright as its part of the music, the writing as all of them together
          float lit = min(first.r + first.g + first.b + second.r + second.g, 1.);
          float loud = dot(first, heads.xyz) + second.r * heads.w + second.g * dot(heads, vec4(.25));
          color.rgb *= mix(1., .15 + 1.3 * loud / max(lit, .001), min(intensity, 1.) * lit);

          // the lines of the tube, no finer than the screen can show them, and its glow on the beat
          float onScreen = second.b * min(intensity, 1.);
          float line = max(4., 3. * HEIGHT / vSize.y);
          color.rgb *= 1. - onScreen * .2 * (.5 + .5 * sin((1. - vUv.y) * HEIGHT * 6.2832 / line));
          color.rgb += onScreen * beat * intensity * vec3(.09, .10, .01);

          gl_FragColor = color;
        }
      `}
    />
  );
};
