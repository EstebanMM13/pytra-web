import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { Subject, catchError, map, of, startWith, switchMap } from 'rxjs';
import { Game } from '../../core/models/game.model';
import { GameService } from '../../core/services/game.service';
import { Navbar } from '../../shared/navbar/navbar';
import { ICONS } from '../../shared/ui/icons';
import { Skeleton } from '../../shared/ui/skeleton';
import { GameTimeline } from '../sagas/game-timeline';
import { developerGames, gameGroupFigures, publisherGames, sagaYearRange } from '../sagas/saga.logic';
import { statsFormat } from './stats-format';
import { StatsKpi, StatsKpiStrip } from './stats-kpi';
import { StatsLoadError } from './stats-load-error';
import { StatsPageHeader } from './stats-page-header';
import { STATS_CARD, StatsSectionHead } from './stats-section-head';
import { StatsTabs } from './stats-tabs';

/** Most characters of the studio name read from the URL (longer is not a link the app made). */
const MAX_NAME_LENGTH = 200;

/** Library state: `games` null while loading. */
interface LibraryState {
  games: Game[] | null;
  failed: boolean;
}

/**
 * Studio detail (`/stats/studio?name=`, `&by=publisher` for a publisher), opened from a row of the
 * studios section: the library games whose developer (or publisher) groups with the name the way the library's developer filter does
 * (trimmed, any case, accents folded; see `developerKey`), with indicator tiles (played, hours, rating, platinums) and the saga page's release-order timeline. Figures come
 * from the library list (one cached request), as on the saga page.
 */
@Component({
  selector: 'app-stats-studio',
  imports: [
    Navbar,
    RouterLink,
    TranslatePipe,
    LucideDynamicIcon,
    Skeleton,
    StatsKpi,
    StatsKpiStrip,
    StatsLoadError,
    StatsPageHeader,
    StatsSectionHead,
    StatsTabs,
    GameTimeline,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-navbar />

    <main class="mx-auto flex max-w-7xl flex-col gap-4 px-5 pt-3 pb-8 md:gap-6 md:px-6 md:pt-10 md:pb-12 lg:px-10">
      <app-stats-tabs active="rankings" />
      <app-stats-page-header
        [title]="displayName() || ((publisher() ? 'stats.studio.unknownPublisher' : 'stats.studio.unknown') | translate)"
        [subtitle]="subtitle()"
        backLink="/stats/studios"
        [backQueryParams]="publisher() ? { by: 'publisher' } : null"
        backLabel="stats.studios.title"
        backAria="stats.studio.backAria"
      />

      @let lib = library();
      @if (lib.failed) {
        <app-stats-load-error (retry)="retry()" />
      } @else if (!lib.games) {
        <app-skeleton class="h-[200px] rounded-2xl lg:h-[120px]" />
        <app-skeleton class="h-64 rounded-2xl" />
      } @else if (group(); as g) {
        @if (g.total === 0) {
          <div [class]="card" class="flex flex-col items-center gap-3 px-6 py-12 text-center" data-studio-empty>
            <svg [lucideIcon]="icons.building" [size]="28" class="text-brand-light" aria-hidden="true"></svg>
            <p class="text-sm text-muted">{{ 'stats.studio.empty' | translate }}</p>
          </div>
        } @else {
          <app-stats-kpi-strip data-studio-stats>
            <app-stats-kpi
              [icon]="icons.gamepad2"
              [label]="'sagas.stats.played' | translate"
              [value]="g.played + ' / ' + g.total"
              tone="brand"
              [meter]="g.total ? g.played / g.total : null"
              [meterLabel]="g.played + ' / ' + g.total"
              key="played"
            />
            <app-stats-kpi [icon]="icons.clock" [label]="'sagas.stats.hours' | translate" [value]="format.hours(g.hours)" tone="brand" key="hours" />
            <app-stats-kpi
              [icon]="icons.star"
              [label]="'sagas.stats.avgRating' | translate"
              [value]="g.avgRating !== null ? format.rating(g.avgRating) : null"
              tone="gold"
              key="rating"
            />
            <app-stats-kpi
              [icon]="icons.platinum"
              [label]="'sagas.stats.platinums' | translate"
              [value]="g.platinums ? '' + g.platinums : null"
              key="platinums"
            />
          </app-stats-kpi-strip>

          <section [class]="card" class="flex flex-col gap-2">
            <app-stats-section-head [title]="'sagas.releaseOrder' | translate" />
            <app-game-timeline [games]="g.games" />
            <a
              routerLink="/games"
              [queryParams]="publisher() ? { pub: displayName() } : { dev: displayName() }"
              class="-my-1 inline-flex min-h-11 items-center gap-1 self-start text-sm font-medium text-brand-light hover:underline"
              data-studio-library
            >
              {{ 'stats.studio.inLibrary' | translate }}
              <svg [lucideIcon]="icons.chevronRight" [size]="14" aria-hidden="true"></svg>
            </a>
          </section>
        }
      }
    </main>
  `,
})
export class StatsStudio {
  protected readonly icons = ICONS;
  protected readonly card = STATS_CARD;
  protected readonly format = statsFormat();
  private readonly gameService = inject(GameService);

  /** Studio name from the URL, trimmed and capped. */
  private readonly params = inject(ActivatedRoute).queryParamMap;
  protected readonly name = toSignal(
    this.params.pipe(map((params) => (params.get('name') ?? '').trim().slice(0, MAX_NAME_LENGTH))),
    { initialValue: '' },
  );
  /** A publisher's page (`?by=publisher`): groups and links the library by publisher instead of developer. */
  protected readonly publisher = toSignal(this.params.pipe(map((params) => params.get('by') === 'publisher')), {
    initialValue: false,
  });

  private readonly retry$ = new Subject<void>();
  protected readonly library = toSignal(
    this.retry$.pipe(
      startWith(null),
      switchMap(() =>
        this.gameService.findAll().pipe(
          map((games): LibraryState => ({ games, failed: false })),
          catchError(() => of<LibraryState>({ games: null, failed: true })),
          startWith<LibraryState>({ games: null, failed: false }),
        ),
      ),
    ),
    { initialValue: { games: null, failed: false } satisfies LibraryState },
  );

  protected readonly group = computed(() => {
    const games = this.library().games;
    if (!games) return null;
    return gameGroupFigures(this.publisher() ? publisherGames(games, this.name()) : developerGames(games, this.name()));
  });

  /** The studio as the library spells it (most common spelling), else as linked. */
  protected readonly displayName = computed(() => {
    const games = this.group()?.games ?? [];
    const counts = new Map<string, number>();
    for (const g of games) {
      const name = (this.publisher() ? g.publisher : g.developer)?.trim();
      if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    const best = [...counts].sort(([a, ca], [b, cb]) => cb - ca || a.localeCompare(b))[0];
    return best?.[0] ?? this.name();
  });

  protected readonly subtitle = computed(() => {
    const g = this.group();
    return g && g.total > 0 ? sagaYearRange(g) : null;
  });

  protected retry(): void {
    this.retry$.next();
  }
}
