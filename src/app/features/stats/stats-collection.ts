import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { map } from 'rxjs';
import { COLLECTION_KINDS, CollectionKind } from './stats-collection-kinds';
import { StatsEras } from './stats-eras';
import { StatsGenres } from './stats-genres';
import { StatsLayout } from './stats-layout';
import { statsPeriod } from './stats-period';
import { StatsPlatforms } from './stats-platforms';
import { StatsSagas } from './stats-sagas';
import { StatsStudios } from './stats-studios';
import { StatsSubnav, StatsSubnavItem } from './stats-subnav';

/**
 * Collection tab (`/stats/collection/:kind`): the library's sagas, genres, platforms, studios or
 * release eras, one section each (N3), for the period on screen.
 */
@Component({
  selector: 'app-stats-collection',
  imports: [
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
      <app-stats-subnav statsSubnav [items]="items()" [active]="k" label="stats.collection.label" />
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
}
