import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, of } from 'rxjs';
import { DiaryDay, DiaryLinkedGame, SyncSource } from '../../core/models/diary.model';
import { Experience } from '../../core/models/experience.model';
import { Game } from '../../core/models/game.model';
import { InProgressExperience } from '../../core/models/stats.model';
import { DemoModeService } from '../../core/services/demo-mode.service';
import { DiaryService } from '../../core/services/diary.service';
import { ExperienceService } from '../../core/services/experience.service';
import { GameService } from '../../core/services/game.service';
import { OnlinePlaytimeService } from '../../core/services/online-playtime.service';
import { PlatformRef } from '../../core/models/platform.model';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';
import { StatsService } from '../../core/services/stats.service';
import { ToastService } from '../../shared/toast/toast.service';
import { GameCover } from '../../shared/ui/game-cover';
import { ICONS } from '../../shared/ui/icons';
import { ModalSheet } from '../../shared/ui/modal-sheet';
import { Segmented, SegmentedOption } from '../../shared/ui/segmented';
import { toastApiError } from '../../shared/utils/api-error';
import { formatHours } from '../../shared/pipes/hours.pipe';
import { formatDecimalInput } from '../../shared/utils/decimal-input';
import { HoursInput } from '../../shared/ui/hours-input';
import { ratingLocale } from '../../shared/utils/rating-format';
import { RUN_DATE_MIN, runDateMax } from '../../shared/utils/run-dates';
import { HOUR_STEPS, bumpHoursDraft } from '../games/experience-detail/inline-edit.logic';
import {
  DiaryDraftGame,
  dayLabel,
  dlcFamilies,
  draftForGame,
  draftGoesOnline,
  draftFromDay,
  draftTotal,
  isValidDiaryDate,
  parseDiaryHours,
  platformErrorIndexes,
  playingNowGames,
  presetGameRow,
  runErrorIndexes,
  searchLibrary,
  switchDraftGame,
  toDayRequest,
} from './diary.logic';

/** Runs a row can be moved to, loaded when the row needs a run chooser. */
type RunOptions = Experience[] | 'loading' | 'error';
/** Online platforms of an online game (empty without an online record or when they failed to load). */
type PlatformOptions = PlatformRef[] | 'loading';

/**
 * Editor of one diary day (modal on web, full-screen sheet on mobile): the games played with their
 * hours as h and min (+30 min / +1 h steps like the run's inline edit), optional notes, and a run
 * chooser when the API cannot tell which run the hours go to. Saving replaces the whole day.
 */
@Component({
  selector: 'app-diary-day-editor',
  imports: [ModalSheet, TranslatePipe, LucideDynamicIcon, GameCover, HoursInput, Segmented, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-modal-sheet
      [title]="title()"
      [saveLabel]="'diary.editor.save' | translate"
      [saving]="saving()"
      [saveDisabled]="loading()"
      (save)="save()"
      (closed)="closed.emit()"
    >
      <!-- The title says the day and opens the date picker behind it to move to another one. -->
      <ng-template #sheetTitle>
        <button
          type="button"
          data-change-day
          (click)="openDatePicker()"
          class="inline-flex max-w-full items-center gap-1.5 rounded-md text-left hover:text-brand-light"
          [attr.aria-label]="title() + ' · ' + ('diary.editor.changeDay' | translate)"
        >
          <span class="min-w-0 truncate">{{ title() }}</span>
          <svg [lucideIcon]="icons.calendar" [size]="16" class="shrink-0 text-brand-light" aria-hidden="true"></svg>
        </button>
      </ng-template>
      <!-- The day's total, always in view next to Cancel / Save. -->
      <ng-template #sheetFooter>
        <p class="text-sm font-semibold text-text-2" data-day-total aria-live="polite">
          {{ 'diary.editor.totalOf' | translate: { hours: total() } }}
        </p>
      </ng-template>
      <div class="flex flex-col gap-5">
        <div class="relative h-0">
          <input
            #dateInput
            type="date"
            data-diary-date
            tabindex="-1"
            class="pointer-events-none absolute bottom-0 left-0 h-px w-px opacity-0"
            [attr.aria-label]="'diary.editor.date' | translate"
            [min]="minDate"
            [max]="maxDate"
            [value]="currentDate()"
            (change)="changeDate($any($event.target).value)"
          />
        </div>

        @if (loading()) {
          <p class="text-sm text-muted" role="status">{{ 'diary.editor.loading' | translate }}</p>
        } @else {
          <!-- Game picker: "playing now" chips and a library search -->
          <div class="flex flex-col gap-2.5">
            @if (chips().length) {
              <p class="text-xs font-medium tracking-[0.06em] text-muted uppercase">
                {{ 'diary.editor.playingNow' | translate }}
              </p>
              <div class="flex flex-wrap gap-2" data-playing-chips>
                @for (chip of chips(); track chip.id) {
                  <button
                    type="button"
                    (click)="addGame(chip)"
                    class="press flex max-w-full items-center gap-1.5 rounded-full border border-brand-line bg-brand-tint px-3 py-1.5 text-label font-medium text-brand-light"
                  >
                    <svg
                      [lucideIcon]="icons.plus"
                      [size]="14"
                      class="shrink-0"
                      aria-hidden="true"
                    ></svg>
                    <span class="min-w-0 text-left wrap-break-word">{{ chip.name }}</span>
                  </button>
                }
              </div>
            }
            <label class="sr-only" for="diary-game-search">{{
              'diary.editor.searchLabel' | translate
            }}</label>
            <div class="relative">
              <svg
                [lucideIcon]="icons.search"
                [size]="16"
                class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-faint"
                aria-hidden="true"
              ></svg>
              <input
                id="diary-game-search"
                type="search"
                autocomplete="off"
                class="w-full rounded-lg border border-border bg-bg py-2.5 pr-3 pl-9 text-body text-text"
                [placeholder]="'diary.editor.searchPlaceholder' | translate"
                [value]="query()"
                (input)="query.set($any($event.target).value)"
              />
            </div>
            @if (query().trim()) {
              <ul class="flex flex-col rounded-lg border border-border" data-search-results>
                @for (game of results(); track game.id) {
                  <li>
                    <button
                      type="button"
                      (click)="addGame(game)"
                      class="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-hover"
                    >
                      <app-game-cover
                        decorative
                        size="xs"
                        [url]="game.coverImageUrl"
                        [name]="game.name"
                      />
                      <span class="min-w-0 flex-1 wrap-break-word">{{ game.name }}</span>
                      <svg
                        [lucideIcon]="icons.plus"
                        [size]="16"
                        class="shrink-0 text-brand-light"
                        aria-hidden="true"
                      ></svg>
                    </button>
                  </li>
                } @empty {
                  <li class="px-3 py-2.5 text-sm text-muted">
                    {{ 'diary.editor.noResults' | translate }}
                  </li>
                }
              </ul>
            }
          </div>

          <!-- Games of the day -->
          <div class="flex flex-col gap-3">
            @for (game of games(); track game.gameId; let i = $index) {
              <div
                class="flex flex-col gap-2.5 rounded-xl border border-card-border bg-surface p-3"
                data-diary-row
              >
                <!-- One line from md (cover, name, hours, remove); the hours drop to a second line on mobile. -->
                <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <app-game-cover
                    decorative
                    size="sm"
                    [url]="game.coverImageUrl"
                    [name]="game.gameName"
                  />
                  <div class="min-w-0 flex-1 basis-32">
                    <!-- Leaving the sheet drops unsaved edits, like closing it; the URL keeps the day. -->
                    <a
                      [routerLink]="['/games', game.gameId]"
                      class="block text-body font-medium wrap-break-word hover:text-brand-light hover:underline"
                      data-game-link
                      >{{ game.gameName }}</a
                    >
                    @if (syncTag(game)) {
                      <span
                        class="mt-1 inline-flex items-center gap-1 rounded-full bg-hover px-2 py-0.5 text-caption text-text-2"
                        data-synced-tag
                      >
                        <svg [lucideIcon]="icons.refreshCw" [size]="11" aria-hidden="true"></svg>
                        {{ syncTag(game) }}
                      </span>
                    } @else if (goesOnline(game)) {
                      <p class="text-xs text-muted wrap-break-word">
                        {{ 'diary.editor.toOnline' | translate }}
                      </p>
                    } @else if (game.runLabel) {
                      <p class="text-xs text-muted wrap-break-word">
                        {{ 'diary.editor.toRun' | translate: { run: game.runLabel } }}
                        @if (!runOptions()[game.gameId]) {
                          <button
                            type="button"
                            class="ml-1 text-brand-light hover:underline"
                            (click)="loadRuns(game.gameId)"
                          >
                            {{ 'diary.editor.changeRun' | translate }}
                          </button>
                        }
                      </p>
                    }
                  </div>
                  <div class="order-last flex w-full items-stretch gap-1.5 md:order-none md:w-[17.5rem] md:shrink-0">
                    <app-hours-input
                      class="flex-[2] font-mono text-sm text-faint"
                      [fieldClass]="
                        'min-h-11 w-full min-w-0 rounded-lg border bg-bg px-2 font-mono text-lg font-bold text-text ' +
                        (invalid().has(i) ? 'border-danger' : 'border-border-strong')
                      "
                      [label]="'diary.editor.hoursLabel' | translate: { name: game.gameName }"
                      [invalid]="invalid().has(i)"
                      [value]="game.hoursText"
                      (valueChange)="setHours(i, $event)"
                    />
                    @for (step of hourSteps; track step) {
                      <button
                        type="button"
                        class="min-h-11 min-w-0 flex-1 rounded-lg border border-brand-line bg-brand-tint font-mono text-label font-semibold text-brand-light hover:bg-brand-tint/80"
                        [attr.aria-label]="
                          'run.inlineAddHours' | translate: { hours: stepLabel(step) }
                        "
                        (mousedown)="$event.preventDefault()"
                        (click)="bump(i, step)"
                      >
                        +{{ stepLabel(step) }}
                      </button>
                    }
                  </div>
                  <button
                    type="button"
                    (click)="removeGame(i)"
                    class="grid size-10 shrink-0 place-items-center rounded-lg text-faint hover:bg-hover hover:text-text"
                    [attr.aria-label]="'diary.editor.remove' | translate: { name: game.gameName }"
                  >
                    <svg [lucideIcon]="icons.x" [size]="18"></svg>
                  </button>
                </div>

                @if (families().get(game.gameId); as family) {
                  <label
                    class="flex flex-col gap-1 rounded-lg border border-border p-2.5 text-sm"
                    data-dlc-chooser
                  >
                    <span class="text-xs text-muted">{{ 'diary.editor.playedWhich' | translate }}</span>
                    <select
                      class="rounded-lg border border-border bg-bg px-3 py-2 text-body text-text"
                      [attr.aria-label]="'diary.editor.playedWhichLabel' | translate: { name: game.gameName }"
                      (change)="switchGame(i, $any($event.target).value)"
                    >
                      @for (member of family; track member.id) {
                        <option [value]="member.id" [selected]="member.id === game.gameId">
                          {{
                            (member.parentGameId == null
                              ? 'diary.editor.baseGameOption'
                              : 'diary.editor.dlcOption'
                            ) | translate: { name: member.name }
                          }}
                        </option>
                      }
                    </select>
                  </label>
                }
                @if (game.category === 'HYBRID' && !game.autoSynced) {
                  <div
                    role="group"
                    [attr.aria-label]="'diary.editor.targetLabel' | translate: { name: game.gameName }"
                    data-target-chooser
                  >
                    <app-segmented
                      stretch
                      size="sm"
                      [options]="targetOptions"
                      [value]="game.online ? 'online' : 'campaign'"
                      (valueChange)="setTarget(i, $event === 'online')"
                    />
                  </div>
                }
                @if (outsideSyncSource(game); as source) {
                  <label class="flex items-center gap-2 text-sm text-text-2" data-outside-sync>
                    <input
                      type="checkbox"
                      class="size-4 accent-brand"
                      [checked]="game.outsideSync"
                      (change)="setOutsideSync(i, $any($event.target).checked)"
                    />
                    {{ 'diary.editor.outsideSync' | translate: { source: sourceLabel(source) } }}
                  </label>
                }
                @if (!goesOnline(game) && runOptions()[game.gameId]; as options) {
                  <div
                    class="flex flex-col gap-2 rounded-lg border p-2.5 text-sm"
                    [class]="runMissing().has(game.gameId) ? 'border-danger' : 'border-border'"
                    data-run-chooser
                  >
                    @if (runMissing().has(game.gameId)) {
                      <p class="text-xs text-danger" role="alert">
                        {{ 'diary.editor.runRequired' | translate }}
                      </p>
                    }
                    @if (options === 'loading') {
                      <p class="text-xs text-muted">{{ 'diary.editor.loadingRuns' | translate }}</p>
                    } @else if (options === 'error') {
                      <p class="text-xs text-danger">{{ 'diary.editor.runsError' | translate }}</p>
                    } @else {
                      @if (options.length) {
                        <label class="flex flex-col gap-1">
                          <span class="text-xs text-muted">{{
                            'diary.editor.whichRun' | translate
                          }}</span>
                          <select
                            class="rounded-lg border border-border bg-bg px-3 py-2 text-body text-text"
                            (change)="pickRun(i, $any($event.target).value)"
                          >
                            <option value="" [selected]="game.experienceId === null" disabled>
                              {{ 'diary.editor.pickRun' | translate }}
                            </option>
                            @for (run of options; track run.id) {
                              <option [value]="run.id" [selected]="run.id === game.experienceId">
                                {{ run.runLabel }} · {{ 'status.' + run.status | translate }}
                              </option>
                            }
                          </select>
                        </label>
                      } @else {
                        <p class="text-xs text-muted">{{ 'diary.editor.noRuns' | translate }}</p>
                      }
                      <button
                        type="button"
                        class="self-start text-label font-semibold text-brand-light hover:underline"
                        (click)="newRun(game.gameId)"
                      >
                        + {{ 'diary.editor.newRun' | translate }}
                      </button>
                    }
                  </div>
                }

                @if (invalid().has(i)) {
                  <p class="text-xs text-danger">{{ 'diary.editor.hoursError' | translate }}</p>
                }
                <!-- Platform and note, folded unless the platform is missing and required or there is a note. -->
                <button
                  type="button"
                  data-row-details-toggle
                  class="flex items-center gap-1 self-start text-label font-semibold text-text-3 hover:text-text"
                  [attr.aria-expanded]="detailsOpen(game)"
                  (click)="toggleDetails(game)"
                >
                  {{ (platformChoices(game) ? 'diary.editor.detailsPlatformNote' : 'diary.editor.detailsNote') | translate }}
                  <svg
                    [lucideIcon]="icons.chevronDown"
                    [size]="14"
                    class="transition-transform"
                    [class.rotate-180]="detailsOpen(game)"
                    aria-hidden="true"
                  ></svg>
                </button>
                @if (detailsOpen(game)) {
                  @if (platformChoices(game); as platforms) {
                    <label
                      class="flex flex-col gap-1 rounded-lg border p-2.5 text-sm"
                      [class]="platformMissing().has(game.gameId) ? 'border-danger' : 'border-border'"
                      data-platform-chooser
                    >
                      @if (platformMissing().has(game.gameId)) {
                        <span class="text-xs text-danger" role="alert">
                          {{ 'diary.editor.platformRequired' | translate }}
                        </span>
                      }
                      <span class="text-xs text-muted">{{ 'diary.editor.whichPlatform' | translate }}</span>
                      <select
                        class="rounded-lg border border-border bg-bg px-3 py-2 text-body text-text"
                        (change)="pickPlatform(i, $any($event.target).value)"
                      >
                        <option value="" [selected]="game.platformId === null" disabled>
                          {{ 'diary.editor.pickPlatform' | translate }}
                        </option>
                        @for (platform of platforms; track platform.id) {
                          <option [value]="platform.id" [selected]="platform.id === game.platformId">
                            {{ platform.name }}
                          </option>
                        }
                      </select>
                    </label>
                  }
                  <!-- A comment like the day note: starts at two lines, the user drags its height. -->
                  <textarea
                    rows="2"
                    maxlength="500"
                    data-game-note
                    class="min-h-[2.75rem] resize-y rounded-lg border border-border bg-bg px-3 py-2 text-sm text-text"
                    [placeholder]="'diary.editor.gameNote' | translate"
                    [attr.aria-label]="
                      'diary.editor.gameNoteLabel' | translate: { name: game.gameName }
                    "
                    [value]="game.note"
                    (input)="setNote(i, $any($event.target).value)"
                  ></textarea>
                }
              </div>
            } @empty {
              <p
                class="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted"
              >
                {{ 'diary.editor.empty' | translate }}
              </p>
            }
          </div>

          <label class="flex flex-col gap-1.5 text-sm">
            <span class="text-muted">{{ 'diary.editor.dayNote' | translate }}</span>
            <textarea
              rows="3"
              data-day-note
              maxlength="1000"
              class="rounded-lg border border-border bg-bg px-3 py-2 text-body text-text"
              [placeholder]="'diary.editor.dayNotePlaceholder' | translate"
              [value]="note()"
              (input)="note.set($any($event.target).value)"
            ></textarea>
          </label>

          @if (existing()) {
            <button
              type="button"
              data-delete-day
              (click)="deleteDay()"
              [disabled]="saving()"
              class="flex items-center justify-center gap-2 self-start rounded-lg border border-border px-3.5 py-2 text-label font-semibold text-danger hover:bg-hover disabled:opacity-50"
            >
              <svg [lucideIcon]="icons.trash" [size]="15" aria-hidden="true"></svg>
              {{
                (confirmDelete() ? 'diary.editor.confirmDelete' : 'diary.editor.delete') | translate
              }}
            </button>
          }

        }
      </div>
    </app-modal-sheet>
  `,
})
export class DiaryDayEditor implements OnInit {
  protected readonly icons = ICONS;
  protected readonly hourSteps = HOUR_STEPS;
  protected readonly minDate = RUN_DATE_MIN;
  protected readonly maxDate = runDateMax();

  private readonly dateInput = viewChild.required<ElementRef<HTMLInputElement>>('dateInput');
  private readonly diaryService = inject(DiaryService);
  private readonly gameService = inject(GameService);
  private readonly statsService = inject(StatsService);
  private readonly experienceService = inject(ExperienceService);
  private readonly onlinePlaytimeService = inject(OnlinePlaytimeService);
  private readonly runFormLauncher = inject(RunFormLauncher);
  private readonly demoMode = inject(DemoModeService);
  private readonly toast = inject(ToastService);
  private readonly translate = inject(TranslateService);

  /** Day opened (`yyyy-mm-dd`). */
  readonly date = input.required<string>();
  /** Game to log (`?game=`): its line is added (or the existing one focused), ready for the hours. */
  readonly presetGame = input<number | null>(null);
  /** The day was saved (null: it was left empty or deleted) — `date` is the day's date. */
  readonly saved = output<{ date: string; day: DiaryDay | null }>();
  readonly closed = output<void>();

  protected readonly currentDate = signal('');
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly existing = signal(false);
  protected readonly confirmDelete = signal(false);
  protected readonly note = signal('');
  protected readonly games = signal<DiaryDraftGame[]>([]);
  protected readonly query = signal('');
  protected readonly invalid = signal<ReadonlySet<number>>(new Set());
  /** Games the API could not place on a run. */
  protected readonly runMissing = signal<ReadonlySet<number>>(new Set());
  protected readonly runOptions = signal<Record<number, RunOptions>>({});
  /** Online platforms per online game, loaded once the game is in the day. */
  private readonly platformOptions = signal<Record<number, PlatformOptions>>({});
  /** Games linked to a playtime sync, by game id (empty until loaded or when it fails). */
  private readonly linkedGames = signal<Record<number, DiaryLinkedGame>>({});
  /** Online games played on several platforms whose platform is still missing. */
  protected readonly platformMissing = signal<ReadonlySet<number>>(new Set());
  /** Rows whose platform and note the user folded or unfolded, by game id (the rest follow `detailsOpen`). */
  private readonly detailsToggled = signal<Record<number, boolean>>({});

  private readonly library = signal<Game[]>([]);
  private readonly playing = signal<InProgressExperience[]>([]);
  /** The library and the runs in progress arrived (or failed): the preset game can be checked. */
  private readonly libraryLoaded = signal(false);
  private readonly playingLoaded = signal(false);
  /** Preset game already handled, so later edits (removing its line) are kept. */
  private presetHandled: number | null = null;
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly lang = computed(() => this.translate.currentLang() ?? 'es');
  private readonly locale = computed(() => ratingLocale(this.lang()));
  /** Game a "new run" was opened for: the created run is picked for it. */
  private newRunFor: number | null = null;

  protected readonly title = computed(() =>
    this.currentDate() ? dayLabel(this.currentDate(), this.locale(), new Date().getFullYear()) : '',
  );
  private readonly pickedIds = computed(() => new Set(this.games().map((g) => g.gameId)));
  /** Base game and DLCs a row can send its hours to, by game id (games with DLCs only). */
  protected readonly families = computed(() => dlcFamilies(this.library()));
  protected readonly chips = computed(() => playingNowGames(this.playing(), this.pickedIds()));
  protected readonly results = computed(() =>
    searchLibrary(this.library(), this.query(), this.pickedIds()),
  );
  protected readonly total = computed(() =>
    formatHours(draftTotal(this.games()), this.locale()),
  );

  constructor() {
    this.gameService
      .findAll()
      .pipe(
        takeUntilDestroyed(),
        catchError(() => of([] as Game[])),
      )
      .subscribe((games) => {
        this.library.set(games);
        this.libraryLoaded.set(true);
      });
    this.statsService
      .getInProgress()
      .pipe(
        takeUntilDestroyed(),
        catchError(() => of([] as InProgressExperience[])),
      )
      .subscribe((runs) => {
        this.playing.set(runs);
        this.playingLoaded.set(true);
      });
    this.diaryService
      .findLinkedGames()
      .pipe(
        takeUntilDestroyed(),
        catchError(() => of([] as DiaryLinkedGame[])),
      )
      .subscribe((games) => this.linkedGames.set(Object.fromEntries(games.map((g) => [g.gameId, g]))));
    this.runFormLauncher.saved$.pipe(takeUntilDestroyed()).subscribe(({ experience, created }) => {
      const gameId = this.newRunFor;
      if (!created || gameId === null || experience.gameId !== gameId) return;
      this.newRunFor = null;
      this.runOptions.update((all) => {
        const current = all[gameId];
        return {
          ...all,
          [gameId]: Array.isArray(current) ? [...current, experience] : [experience],
        };
      });
      this.updateGame(gameId, { experienceId: experience.id, runLabel: experience.runLabel });
    });
    // A day opened before the library loaded has rows without category: complete them once it arrives.
    effect(() => {
      const library = this.library();
      if (!library.length) return;
      const categories = new Map(library.map((g) => [g.id, g.category]));
      untracked(() => {
        if (!this.games().some((g) => g.category === null && categories.has(g.gameId))) return;
        this.games.update((games) =>
          games.map((g) => (g.category === null ? { ...g, category: categories.get(g.gameId) ?? null } : g)),
        );
      });
    });
    // `?game=`: once the day, the library and the runs in progress are in, add or focus that game's line.
    effect(() => {
      const gameId = this.presetGame();
      if (gameId === null || this.loading() || !this.libraryLoaded() || !this.playingLoaded()) return;
      untracked(() => {
        if (this.presetHandled === gameId) return;
        this.presetHandled = gameId;
        const preset = presetGameRow(this.games(), this.library(), this.playing(), gameId);
        if (!preset) return;
        this.games.set([...preset.games]);
        this.focusHours(preset.index);
      });
    });
    // Online games (their category may only be known once the library loads) need their platforms.
    // A game played online on a single platform has it preselected (lines saved without one included).
    effect(() => {
      const known = this.platformOptions();
      for (const game of this.games()) {
        if (!draftGoesOnline(game) || game.autoSynced) continue;
        const options = known[game.gameId];
        if (options === undefined) {
          untracked(() => this.loadPlatforms(game.gameId));
        } else if (Array.isArray(options) && options.length === 1 && game.platformId === null) {
          untracked(() => this.preselectPlatform(game.gameId, options[0].id));
        }
      }
    });
  }

  /** Where a HYBRID game's hours go: its campaign (a run) or its online playtime. */
  protected readonly targetOptions: readonly SegmentedOption<'campaign' | 'online'>[] = [
    { value: 'campaign', label: 'diary.editor.toCampaignOption' },
    { value: 'online', label: 'diary.editor.toOnlineOption' },
  ];

  protected goesOnline(game: DiaryDraftGame): boolean {
    return draftGoesOnline(game);
  }

  /** Sends a HYBRID row's hours to the online playtime or to a run; the other side's error is moot. */
  protected setTarget(index: number, online: boolean): void {
    const game = this.games()[index];
    if (!game || game.online === online) return;
    this.updateAt(index, { online });
    const drop = (ids: ReadonlySet<number>) => new Set([...ids].filter((id) => id !== game.gameId));
    if (online) this.runMissing.update(drop);
    else this.platformMissing.update(drop);
  }

  /** Sends a row's hours to its base game or one of its DLCs (the day's row for that game, if any). */
  protected switchGame(index: number, value: string): void {
    const game = this.games()[index];
    const target = game ? this.families().get(game.gameId)?.find((g) => g.id === Number(value)) : undefined;
    if (!game || !target) return;
    this.games.set([...switchDraftGame(this.games(), index, target, this.playing(), this.lang())]);
    // Row indexes may shift and the old game left the day: its pending errors no longer apply.
    this.invalid.set(new Set());
    const drop = (ids: ReadonlySet<number>) => new Set([...ids].filter((id) => id !== game.gameId));
    this.runMissing.update(drop);
    this.platformMissing.update(drop);
  }

  /** Online platform a row's hours go to: the picked one, or the only one the game is played on. */
  private onlinePlatformOf(game: DiaryDraftGame): number | null {
    if (!draftGoesOnline(game)) return null;
    if (game.platformId !== null) return game.platformId;
    const options = this.platformOptions()[game.gameId];
    return Array.isArray(options) && options.length === 1 ? options[0].id : null;
  }

  /** The sync that already counts a row's hours (its online platform is covered by the game's link). */
  private coveringSource(game: DiaryDraftGame): SyncSource | null {
    const link = this.linkedGames()[game.gameId];
    const platformId = this.onlinePlatformOf(game);
    if (!link || platformId === null) return null;
    return link.covered.find((c) => c.platformId === platformId)?.source ?? null;
  }

  /**
   * Header tag of a row whose hours a sync counts: a sync-written line, or a line on a platform the link
   * covers (unless played outside the store). Null when the row adds its hours.
   */
  protected syncTag(game: DiaryDraftGame): string | null {
    if (game.autoSynced) return this.translate.instant('diary.syncedTag');
    const link = this.linkedGames()[game.gameId];
    if (link && !draftGoesOnline(game)) {
      // The run's platform decides; it is only known to the API.
      const sources = link.sources.map((s) => this.sourceLabel(s)).join('/');
      return this.translate.instant('diary.editor.linkedRun', { sources });
    }
    const source = this.coveringSource(game);
    if (!source || (source === 'STEAM' && game.outsideSync)) return null;
    return this.translate.instant('diary.editor.coveredBy', { source: this.sourceLabel(source) });
  }

  /** Steam on PC is ambiguous (Epic, GOG… are PC too): ask whether it was played outside Steam. */
  protected outsideSyncSource(game: DiaryDraftGame): SyncSource | null {
    return !game.autoSynced && this.coveringSource(game) === 'STEAM' ? 'STEAM' : null;
  }

  protected sourceLabel(source: SyncSource): string {
    return source === 'STEAM' ? 'Steam' : source === 'PSN' ? 'PSN' : 'Android';
  }

  protected setOutsideSync(index: number, outsideSync: boolean): void {
    this.updateAt(index, { outsideSync });
  }

  /** The platforms to pick from for a row: only for an online game played on two or more. */
  protected platformChoices(game: DiaryDraftGame): PlatformRef[] | null {
    if (!draftGoesOnline(game) || game.autoSynced) return null;
    const options = this.platformOptions()[game.gameId];
    return Array.isArray(options) && options.length >= 2 ? options : null;
  }

  /**
   * The row's platform and note are unfolded: as the user left them, else when the platform is required
   * and missing or the row has a note. A platform the save found missing always shows.
   */
  protected detailsOpen(game: DiaryDraftGame): boolean {
    if (this.platformMissing().has(game.gameId)) return true;
    const toggled = this.detailsToggled()[game.gameId];
    if (toggled !== undefined) return toggled;
    return !!game.note.trim() || (this.platformChoices(game) !== null && game.platformId === null);
  }

  protected toggleDetails(game: DiaryDraftGame): void {
    this.keepDetails(game.gameId, !this.detailsOpen(game));
  }

  /** Fixes a row's details open or closed, so picking its platform or clearing its note does not fold it. */
  private keepDetails(gameId: number, open: boolean): void {
    this.detailsToggled.update((all) => ({ ...all, [gameId]: open }));
  }

  protected pickPlatform(index: number, value: string): void {
    const game = this.games()[index];
    const platform = game ? this.platformChoices(game)?.find((p) => p.id === Number(value)) : undefined;
    if (!game || !platform) return;
    this.keepDetails(game.gameId, true);
    this.updateAt(index, { platformId: platform.id });
    this.platformMissing.update((ids) => new Set([...ids].filter((id) => id !== game.gameId)));
  }

  private loadPlatforms(gameId: number): void {
    this.platformOptions.update((all) => ({ ...all, [gameId]: 'loading' }));
    this.onlinePlaytimeService.findByGame(gameId).subscribe({
      next: (playtime) => this.platformOptions.update((all) => ({ ...all, [gameId]: playtime.platforms ?? [] })),
      // No online record yet (404) or a failure: nothing to pick, the API decides.
      error: () => this.platformOptions.update((all) => ({ ...all, [gameId]: [] })),
    });
  }

  private preselectPlatform(gameId: number, platformId: number): void {
    this.games.update((games) =>
      games.map((g) =>
        g.gameId === gameId && g.platformId === null && draftGoesOnline(g) && !g.autoSynced ? { ...g, platformId } : g,
      ),
    );
  }

  /** Opens the native date picker of the hidden date input (focus and click where `showPicker` is missing). */
  protected openDatePicker(): void {
    const input = this.dateInput().nativeElement;
    try {
      if (typeof input.showPicker === 'function') {
        input.showPicker();
        return;
      }
    } catch {
      // Not allowed (e.g. not a user gesture): fall back below.
    }
    input.focus();
    input.click();
  }

  ngOnInit(): void {
    this.load(this.date());
  }

  protected changeDate(value: string): void {
    if (isValidDiaryDate(value) && value !== this.currentDate()) {
      this.load(value);
    }
  }

  protected addGame(
    game: Pick<Game, 'id' | 'name' | 'coverImageUrl'> & { category?: Game['category'] },
  ): void {
    if (this.pickedIds().has(game.id)) return;
    const category =
      game.category ?? this.library().find((g) => g.id === game.id)?.category ?? null;
    this.games.update((games) => [...games, draftForGame({ ...game, category })]);
    this.query.set('');
  }

  protected removeGame(index: number): void {
    const removed = this.games()[index];
    this.games.update((games) => games.filter((_, i) => i !== index));
    this.invalid.set(new Set());
    if (removed) {
      this.runMissing.update((ids) => new Set([...ids].filter((id) => id !== removed.gameId)));
    }
  }

  protected setHours(index: number, text: string): void {
    this.updateAt(index, { hoursText: text });
    if (this.invalid().has(index) && parseDiaryHours(text) !== null) {
      this.invalid.update((set) => new Set([...set].filter((i) => i !== index)));
    }
  }

  protected bump(index: number, step: number): void {
    const game = this.games()[index];
    if (!game) return;
    const next = bumpHoursDraft(game.hoursText, 0, step, this.lang());
    // Never past the daily limit.
    this.setHours(
      index,
      (parseDiaryHours(next) ?? 0) > 0 ? next : formatDecimalInput(24, this.lang()),
    );
  }

  protected setNote(index: number, text: string): void {
    const game = this.games()[index];
    if (game) this.keepDetails(game.gameId, true);
    this.updateAt(index, { note: text });
  }

  /** "30 min" / "1 h", for the quick hour steps. */
  protected stepLabel(step: number): string {
    return formatHours(step, this.locale());
  }

  protected loadRuns(gameId: number): void {
    this.runOptions.update((all) => ({ ...all, [gameId]: 'loading' }));
    this.experienceService.findAllByGame(gameId).subscribe({
      next: (runs) => this.runOptions.update((all) => ({ ...all, [gameId]: runs })),
      error: () => this.runOptions.update((all) => ({ ...all, [gameId]: 'error' })),
    });
  }

  protected pickRun(index: number, value: string): void {
    const game = this.games()[index];
    const options = game ? this.runOptions()[game.gameId] : undefined;
    const run = Array.isArray(options) ? options.find((r) => r.id === Number(value)) : undefined;
    if (!game || !run) return;
    this.updateAt(index, { experienceId: run.id, runLabel: run.runLabel });
    this.runMissing.update((ids) => new Set([...ids].filter((id) => id !== game.gameId)));
  }

  protected newRun(gameId: number): void {
    this.newRunFor = gameId;
    this.runFormLauncher.openNewRun(gameId);
  }

  protected save(): void {
    const result = toDayRequest(this.note(), this.games());
    if (!result.ok) {
      this.invalid.set(new Set(result.invalid));
      return;
    }
    const noPlatform = this.games().filter((g) => this.platformChoices(g) && g.platformId === null);
    if (noPlatform.length) {
      this.platformMissing.set(new Set(noPlatform.map((g) => g.gameId)));
      return;
    }
    const date = this.currentDate();
    this.saving.set(true);
    this.diaryService.saveDay(date, result.request).subscribe({
      next: (day) => {
        this.saving.set(false);
        this.toast.success(
          this.translate.instant(day ? 'diary.toast.saved' : 'diary.toast.deleted'),
        );
        this.saved.emit({ date, day });
      },
      error: (err: unknown) => {
        this.saving.set(false);
        const rows = runErrorIndexes(err);
        if (rows) {
          this.showRunChoosers(rows);
          this.toast.error(this.translate.instant('diary.editor.runRequiredToast'));
          return;
        }
        const platformRows = platformErrorIndexes(err);
        if (platformRows) {
          // The online platforms changed since they loaded: reload them and ask again.
          const ids = platformRows.map((i) => this.games()[i]?.gameId).filter((id): id is number => id !== undefined);
          ids.forEach((id) => this.loadPlatforms(id));
          this.platformMissing.set(new Set(ids));
          this.toast.error(this.translate.instant('diary.editor.platformRequired'));
          return;
        }
        toastApiError(this.toast, this.translate, err, 'diary.toast.saveError');
      },
    });
  }

  protected deleteDay(): void {
    if (!this.confirmDelete()) {
      this.confirmDelete.set(true);
      return;
    }
    if (this.demoMode.blockWrite()) return;
    const date = this.currentDate();
    this.saving.set(true);
    this.diaryService.deleteDay(date).subscribe({
      next: () => {
        this.saving.set(false);
        this.toast.success(this.translate.instant('diary.toast.deleted'));
        this.saved.emit({ date, day: null });
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.confirmDelete.set(false);
        toastApiError(this.toast, this.translate, err, 'diary.toast.deleteError');
      },
    });
  }

  private load(date: string): void {
    this.currentDate.set(date);
    this.loading.set(true);
    this.confirmDelete.set(false);
    this.invalid.set(new Set());
    this.runMissing.set(new Set());
    this.runOptions.set({});
    this.platformMissing.set(new Set());
    this.detailsToggled.set({});
    this.diaryService.findDay(date).subscribe({
      next: (day) => {
        if (date !== this.currentDate()) return;
        this.existing.set(true);
        this.note.set(day.note ?? '');
        this.games.set(draftFromDay(day, this.library(), this.lang()));
        this.loading.set(false);
      },
      error: (err: unknown) => {
        if (date !== this.currentDate()) return;
        this.existing.set(false);
        this.note.set('');
        this.games.set([]);
        this.loading.set(false);
        if (!(err instanceof HttpErrorResponse && err.status === 404)) {
          toastApiError(this.toast, this.translate, err, 'diary.toast.loadError');
        }
      },
    });
  }

  private showRunChoosers(rows: number[]): void {
    const games = this.games();
    const ids = rows.map((i) => games[i]?.gameId).filter((id): id is number => id !== undefined);
    this.runMissing.set(new Set(ids));
    for (const id of ids) {
      if (!Array.isArray(this.runOptions()[id])) this.loadRuns(id);
    }
  }

  /** Puts the cursor in a row's hours (the sheet lives in <body>, so it is looked up there). */
  private focusHours(index: number): void {
    afterNextRender(
      () => {
        const row = this.document.querySelectorAll('[data-diary-row]')[index];
        row?.querySelector<HTMLInputElement>('app-hours-input input')?.focus();
      },
      { injector: this.injector },
    );
  }

  private updateAt(index: number, change: Partial<DiaryDraftGame>): void {
    this.games.update((games) => games.map((g, i) => (i === index ? { ...g, ...change } : g)));
  }

  private updateGame(gameId: number, change: Partial<DiaryDraftGame>): void {
    this.games.update((games) => games.map((g) => (g.gameId === gameId ? { ...g, ...change } : g)));
    this.runMissing.update((ids) => new Set([...ids].filter((id) => id !== gameId)));
  }
}
