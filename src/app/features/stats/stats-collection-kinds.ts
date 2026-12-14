import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

/** What the collection tab ranks, one section each (`/stats/collection/<kind>`). */
export const COLLECTION_KINDS = ['sagas', 'genres', 'platforms', 'studios', 'eras'] as const;
export type CollectionKind = (typeof COLLECTION_KINDS)[number];

export function isCollectionKind(value: string | null | undefined): value is CollectionKind {
  return COLLECTION_KINDS.includes(value as CollectionKind);
}

/**
 * An unknown `/stats/collection/<kind>` lands on the sagas, with the same query params. Kept out
 * of the page's file so the routes do not load the page eagerly.
 */
export const collectionKindGuard: CanActivateFn = (route) =>
  isCollectionKind(route.paramMap.get('kind'))
    ? true
    : inject(Router).createUrlTree(['/stats/collection', COLLECTION_KINDS[0]], { queryParams: route.queryParams });
