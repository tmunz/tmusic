import { act, render } from '@testing-library/react';
import { useTronStore, USER_CHARACTER_ID } from '../state/TronStore';
import { Character } from './Character';

jest.mock('@react-three/fiber', () => ({ useFrame: jest.fn() }));
jest.mock('./LightWall', () => ({ LightWall: () => null }));
jest.mock('./useLightWallCollision', () => ({ useLightWallCollision: () => ({}) }));
jest.mock('../game/useLightCycleBattleHandler', () => ({ useLightCycleBattleHandler: () => ({}) }));
jest.mock('../object/vehicle/Vehicle', () => {
  const { forwardRef, useImperativeHandle } = jest.requireActual('react');
  const { Object3D } = jest.requireActual('three');
  return {
    Vehicle: forwardRef((_: object, ref: React.Ref<unknown>) => {
      useImperativeHandle(ref, () => ({
        getObject: () => new Object3D(),
        getParams: () => ({ maxSpeed: 60, minSpeed: 0 }),
      }));
      return null;
    }),
  };
});

const maxSpeed = () => useTronStore.getState().characters[USER_CHARACTER_ID].speed.max;

it('should be able to drive again after the store has been reset', () => {
  render(<Character id={USER_CHARACTER_ID} getControlsState={() => ({ direction: 0, acceleration: 0, camera: 0 })} />);
  expect(maxSpeed()).toBe(60);

  act(() => useTronStore.getState().init());

  expect(maxSpeed()).toBe(60);
});
