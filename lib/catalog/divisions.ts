import type { Division, DivisionId } from './types';

export const DIVISIONS: Partial<Record<DivisionId, Division>> = {};

export const DIVISION_LIST: Division[] = [];

export function getDivision(id: string): Division | undefined {
  return DIVISIONS[id as DivisionId];
}
