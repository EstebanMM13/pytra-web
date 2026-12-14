import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { map } from 'rxjs';
import { ICONS } from '../../shared/ui/icons';
import { COLLECTION_KINDS, CollectionKind } from './stats-collection-kinds';
import { StatsEras } from './stats-eras';
import { StatsGenres } from './stats-genres';
import { StatsLayout } from './stats-layout';
import { statsPeriod } from './stats-period';
import { StatsPlatforms } from './stats-platforms';
import { StatsSagas } from './stats-sagas';
import { StatsStudios } from './stats-studios';
import { StatsSubnav, StatsSubnavItem } from './stats-subnav';

/** Kinds whose figures follow a picked year; the others show all time with a notice. */
const YEAR_KINDS: ReadonlySet<CollectionKind> = new Set<CollectionKind>(['platforms']);

/**
 * Collection tab (`/stats/collection/:kind`): the library's sagas, genres, platforms, studios or
 * release eras, one section each (N3), for the period on screen.
 */
@Component({
  selector: 'app-stats-collection',
  imports: [
    LucideDynamicIcon,
    StatsEras,
    StatsGenres,
    StatsLayout,
    StatsPlatforms,
    StatsSagas,
    StatsStudios,
    StatsSubnav,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let k = kind();
    <app-stats-layout
      tab="collection"
      [period]="period"
      [title]="'stats.' + k + '.heading.lead' | translate"
      [highlight]="'stats.' + k + '.heading.key' | translate"
      [subtitle]="'stats.' + k + '.subtitle' | translate"
    >
      <app-stats-subnav [items]="items()" [active]="k" label="stats.collection.label" />
      @if (allTimeOnly()) {
        <p class="-mt-1 flex items-center gap-1.5 text-xs text-faint md:-mt-3" data-all-time-only>
          <svg [lucideIcon]="icons.info" [size]="14" aria-hidden="true"></svg>
          {{ 'stats.allTimeOnly' | translate }}
        </p>
      }
      @switch (k) {
        @case ('sagas') {
          <app-stats-sagas [year]="year()" />
        }
        @case ('genres') {
          <app-stats-genres [year]="year()" />
        }
        @case ('platforms') {
          <app-stats-platforms [year]="year()" />
        }
        @case ('studios') {
          <app-stats-studios [year]="year()" />
        }
        @case ('eras') {
          <app-stats-eras [year]="year()" />
        }
      }
    </app-stats-layout>
  `,
})
export class StatsCollection {
  protected readonly icons = ICONS;
  protected readonly period = statsPeriod();
  protected readonly year = this.period.year;
  private readonly route = inject(ActivatedRoute);
  /** The section in the URL (`collectionKindGuard` lets only known ones through). */
  protected readonly kind = toSignal(this.route.paramMap.pipe(map((params) => params.get('kind') as CollectionKind)), {
    initialValue: (this.route.snapshot.paramMap.get('kind') ?? COLLECTION_KINDS[0]) as CollectionKind,
  });

  protected readonly items = computed<StatsSubnavItem[]>(() => {
    const queryParams = this.period.params();
    return COLLECTION_KINDS.map((key) => ({ key, label: `stats.rankings.${key}`, link: `/stats/collection/${key}`, queryParams }));
  });

  /** A year is picked but the section only has all-time figures. */
  protected readonly allTimeOnly = computed(() => this.year() !== null && !YEAR_KINDS.has(this.kind()));
}
