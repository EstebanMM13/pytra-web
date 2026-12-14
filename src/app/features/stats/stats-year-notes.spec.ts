import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { YearNote } from '../../core/models/stats.model';
import { StatsService } from '../../core/services/stats.service';
import { StatsYearNotes } from './stats-year-notes';

@Component({
  imports: [StatsYearNotes],
  template: `<app-stats-year-notes [year]="year()" [note]="note()" />`,
})
class Host {
  readonly year = signal(2025);
  readonly note = signal<YearNote>({ summary: 'Old', highlights: null, updatedAt: '2025-12-01T10:00:00' });
}

describe('Stats year notes', () => {
  function setup() {
    const saveYearNote = vi.fn(() => of({ summary: 'Great', highlights: null, updatedAt: '2025-12-02T10:00:00' }));
    TestBed.configureTestingModule({
      imports: [Host],
      providers: [provideTranslateService(), { provide: StatsService, useValue: { saveYearNote } }],
    });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const area = () => el.querySelector<HTMLTextAreaElement>('#year-note-summary')!;
    const type = (text: string) => {
      area().value = text;
      area().dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    return { fixture, el, area, type, saveYearNote };
  }

  afterEach(() => TestBed.resetTestingModule());

  it("starts from the year's saved note and saves the edits", () => {
    const { el, area, type, saveYearNote } = setup();
    expect(area().value).toBe('Old');
    type(' Great ');
    [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent!.includes('years.note.save'))!.click();
    expect(saveYearNote).toHaveBeenCalledWith(2025, { summary: 'Great', highlights: null });
  });

  it('keeps unsaved edits when the same year is refreshed, and loads another year', () => {
    const { fixture, area, type } = setup();
    type('Draft');
    fixture.componentInstance.note.set({ summary: 'Old', highlights: null, updatedAt: '2025-12-01T10:00:00' });
    fixture.detectChanges();
    expect(area().value).toBe('Draft');
    fixture.componentInstance.year.set(2024);
    fixture.componentInstance.note.set({ summary: 'Other', highlights: null, updatedAt: null });
    fixture.detectChanges();
    expect(area().value).toBe('Other');
  });
});
