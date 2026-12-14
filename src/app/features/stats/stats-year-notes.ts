import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { YearNote } from '../../core/models/stats.model';
import { StatsService } from '../../core/services/stats.service';
import { ToastService } from '../../shared/toast/toast.service';
import { SectionHeader } from '../../shared/ui/section-header';
import { toastApiError } from '../../shared/utils/api-error';
import { formatRelativeTime } from '../../shared/utils/relative-time';

/** Max length of each yearly note text (YearNoteRequestDto.MAX_LENGTH). */
export const NOTE_MAX_LENGTH = 10_000;

/**
 * The yearly note editor (a summary of the year and its moments), on the summary tab with a year
 * picked. Starts from the year summary's note; a refreshed note (a run saved elsewhere) keeps the
 * unsaved edits of the same year.
 */
@Component({
  selector: 'app-stats-year-notes',
  imports: [SectionHeader, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './stats-year-notes.html',
})
export class StatsYearNotes {
  private readonly statsService = inject(StatsService);
  private readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);

  readonly year = input.required<number>();
  /** The note saved for the year, from its summary. */
  readonly note = input.required<YearNote>();

  protected readonly noteMax = NOTE_MAX_LENGTH;
  protected readonly noteSummary = signal('');
  protected readonly noteHighlights = signal('');
  private readonly savedNote = signal({ summary: '', highlights: '' });
  /** The year the editor holds, so a refresh of the same year keeps its edits. */
  private readonly editorYear = signal<number | null>(null);
  protected readonly noteUpdatedAt = signal<string | null>(null);
  protected readonly savingNote = signal(false);
  protected readonly noteDirty = computed(
    () => this.noteSummary() !== this.savedNote().summary || this.noteHighlights() !== this.savedNote().highlights,
  );
  protected readonly noteTooLong = computed(
    () => this.noteSummary().length > NOTE_MAX_LENGTH || this.noteHighlights().length > NOTE_MAX_LENGTH,
  );
  private readonly lang = computed(() => (this.translate.currentLang() === 'en' ? 'en' : 'es'));
  protected readonly noteSavedAgo = computed(() => formatRelativeTime(this.noteUpdatedAt(), this.lang()));

  constructor() {
    effect(() => {
      const year = this.year();
      const note = this.note();
      untracked(() => {
        // Keep unsaved edits when the same year is refreshed (e.g. after saving a run).
        if (this.editorYear() === year && this.noteDirty()) return;
        this.editorYear.set(year);
        this.reset(note);
      });
    });
  }

  private reset(note: YearNote): void {
    const saved = { summary: note.summary ?? '', highlights: note.highlights ?? '' };
    this.savedNote.set(saved);
    this.noteSummary.set(saved.summary);
    this.noteHighlights.set(saved.highlights);
    this.noteUpdatedAt.set(note.updatedAt);
  }

  protected saveNote(): void {
    const year = this.year();
    if (this.savingNote() || this.noteTooLong()) {
      return;
    }
    const request = {
      summary: this.noteSummary().trim() || null,
      highlights: this.noteHighlights().trim() || null,
    };
    this.savingNote.set(true);
    this.statsService.saveYearNote(year, request).subscribe({
      next: (note) => {
        this.savingNote.set(false);
        this.toast.success(this.translate.instant('years.note.saved'));
        // The user may have switched years meanwhile: never put this note in another year's editor.
        if (year !== this.year()) {
          return;
        }
        this.reset(note);
      },
      error: (err: unknown) => {
        this.savingNote.set(false);
        toastApiError(this.toast, this.translate, err, 'years.note.saveError');
      },
    });
  }

  protected formatCount(value: number): string {
    return value.toLocaleString(this.lang() === 'en' ? 'en-US' : 'es-ES');
  }
}
