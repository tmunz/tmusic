import { PropsWithChildren } from 'react';
import { renderHook } from '@testing-library/react';
import { Box3, Vector3 } from 'three';
import { CollisionObject, CollisionProvider, useCollision } from './CollisionContext';

it('keeps collision API and registered walls stable across parent renders', () => {
  const wrapper = ({ children }: PropsWithChildren) => <CollisionProvider>{children}</CollisionProvider>;
  const { result, rerender, unmount } = renderHook(() => useCollision(), { wrapper });
  const api = result.current;
  const wall = {
    id: 'wall',
    position: new Vector3(),
    boundingBox: new Box3(new Vector3(-1, 0, -1), new Vector3(1, 1, 1)),
  };
  api.registerObject(wall);
  rerender();
  expect(result.current).toBe(api);
  expect(result.current.getObjectById('wall')).toBe(wall);
  expect(result.current.isCellOccupied(0, 0)).toBe(true);
  unmount();
  expect(api._getAllObjects()).toHaveLength(0);
  expect(api.isCellOccupied(0, 0)).toBe(false);
});

function setup(cellSize: number = 2.5) {
  const wrapper = ({ children }: PropsWithChildren) => (
    <CollisionProvider cellSize={cellSize}>{children}</CollisionProvider>
  );
  return renderHook(() => useCollision(), { wrapper }).result.current;
}

const box = (id: string, minX: number, minZ: number, maxX: number, maxZ: number, data = {}) => ({
  id,
  position: new Vector3((minX + maxX) / 2, 0, (minZ + maxZ) / 2),
  boundingBox: new Box3(new Vector3(minX, 0, minZ), new Vector3(maxX, 1, maxZ)),
  ...data,
});

it('keeps cells apart on both sides of zero and far from the origin', () => {
  const api = setup();
  api.registerObject(box('near', -2, -2, -1, -1));
  expect(api.isCellOccupied(-1.5, -1.5)).toBe(true);
  // Mirror images of that cell are different cells.
  expect(api.isCellOccupied(1.5, 1.5)).toBe(false);
  expect(api.isCellOccupied(-1.5, 1.5)).toBe(false);
  expect(api.isCellOccupied(1.5, -1.5)).toBe(false);

  api.registerObject(box('far', 250000, -750001, 250001, -750000));
  expect(api.isCellOccupied(250000.5, -750000.5)).toBe(true);
  expect(api.isCellOccupied(-750000.5, 250000.5)).toBe(false);
  expect(api._getAllCells().map(cell => cell.cell)).toContain('-1,-1');

  api.unregisterObject('near');
  expect(api.isCellOccupied(-1.5, -1.5)).toBe(false);
});

it('can look past chosen objects when asking whether a cell is taken', () => {
  const api = setup();
  api.registerObject(box('mine', 0, 0, 1, 1, { playerId: 'a' }));
  const mine = (object: CollisionObject) => object.playerId === 'a';
  expect(api.isCellOccupied(0.5, 0.5)).toBe(true);
  expect(api.isCellOccupied(0.5, 0.5, mine)).toBe(false);
  api.registerObject(box('theirs', 1.5, 1.5, 2, 2, { playerId: 'b' }));
  expect(api.isCellOccupied(0.5, 0.5, mine)).toBe(true);
});

it('measures how close footprints come to a point, across cell borders', () => {
  const api = setup();
  // A thin wall just beyond x = 5, where one cell ends and the next begins.
  api.registerObject(box('wall', 5.01, 0, 5.03, 20));
  // The point's own cell is empty, yet the wall is half a unit away.
  expect(api.isCellOccupied(4.4, 10)).toBe(false);
  expect(api.isAreaOccupied(4.4, 10, 1)).toBe(true);
  expect(api.isAreaOccupied(3.5, 10, 1)).toBe(false);
  // Past the end of the wall only the distance to its corner counts.
  expect(api.isAreaOccupied(5, 20.9, 1)).toBe(true);
  expect(api.isAreaOccupied(5.8, 20.8, 1)).toBe(false);
  expect(api.isAreaOccupied(4.4, 10, 1, object => object.id === 'wall')).toBe(false);
});
