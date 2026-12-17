import custom from '..';
import { COVER_EFFECTS, COVER_SHADERS } from './coverShaders';

describe('cover shaders', () => {
  it('has a shader of its own for every effect', () => {
    const shaders = COVER_EFFECTS.map(effect => COVER_SHADERS[effect]);

    expect(new Set(shaders).size).toBe(COVER_EFFECTS.length);
    shaders.forEach(shader => {
      // each says what it does to the cover, once, and all of them draw the result the same way
      expect(shader.match(/vec4 effect\(vec2 uv\)/g)).toHaveLength(1);
      expect(shader.match(/void main\(\)/g)).toHaveLength(1);
      expect(shader).toContain('uniform sampler2D sampleData;');
    });
  });

  it('leaves the cover as it is where that is asked for', () => {
    expect(COVER_SHADERS.none).toMatch(/vec4 effect\(vec2 uv\) \{\s*return cover\(uv\);\s*\}/);
  });

  it('is offered in the settings, the first effect to start with', () => {
    const { effect, intensity } = custom.settings.visualization;

    expect(effect.params?.options).toEqual([...COVER_EFFECTS]);
    expect(effect.value).toBe(COVER_EFFECTS[0]);
    expect(intensity.value).toBeGreaterThan(0);
    expect(intensity.value).toBeLessThanOrEqual(intensity.params?.max);
  });
});
