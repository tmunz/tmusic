import { Object3D } from 'three';

const vehicles = new Map<string, () => Object3D | null>();

export function registerVehicle(id: string, getObject: () => Object3D | null) {
  vehicles.set(id, getObject);
  return () => {
    if (vehicles.get(id) === getObject) vehicles.delete(id);
  };
}

export function getVehicle(id: string): Object3D | null {
  return vehicles.get(id)?.() ?? null;
}
