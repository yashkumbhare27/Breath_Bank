import { latLngToCell, cellToBoundary, gridDisk } from 'h3-js';

export const COARSE_H3_RESOLUTION = 7;

export function coarsenCoordinates(lat: number, lon: number): {
  coarseLat: number;
  coarseLon: number;
  cell: string;
} {
  const coarseLat = Math.round(lat * 100) / 100;
  const coarseLon = Math.round(lon * 100) / 100;
  let cell = '8760b528cffffff';
  try {
    cell = latLngToCell(coarseLat, coarseLon, COARSE_H3_RESOLUTION);
  } catch {
    cell = '8760b528cffffff';
  }
  return { coarseLat, coarseLon, cell };
}

export function getNeighborhoodRingCells(centerCell: string, k = 2): string[] {
  try {
    return gridDisk(centerCell, k);
  } catch {
    return [centerCell];
  }
}

export function getCellPolygon(cell: string): [number, number][] {
  try {
    return cellToBoundary(cell);
  } catch {
    return [];
  }
}
