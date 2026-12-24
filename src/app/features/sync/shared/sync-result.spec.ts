import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { SyncResult, SyncResultCounts } from './sync-result';

describe('SyncResult', () => {
  let fixture: ComponentFixture<SyncResult>;

  function setup(result: Partial<SyncResultCounts> | null) {
    TestBed.configureTestingModule({ providers: [provideTranslateService()] });
    fixture = TestBed.createComponent(SyncResult);
    fixture.componentRef.setInput('source', 'psn');
    fixture.componentRef.setInput('linkedGames', 12);
    fixture.componentRef.setInput(
      'result',
      result && {
        gamesScanned: 10,
        newGamesPending: 4,
        linkedExisting: 3,
        gamesUpdated: 2,
        ignored: 0,
        skipped: 0,
        errored: 0,
        ...result,
      },
    );
    fixture.detectChanges();
  }

  const text = () => (fixture.nativeElement as HTMLElement).textContent;

  it('before any sync only the linked games are known', () => {
    setup(null);
    expect(text()).toContain('sync.result.linked');
    expect(text()).not.toContain('sync.result.new');
    expect(text()).not.toContain('sync.result.updated');
  });

  it('after a sync adds the new games and those with updated hours', () => {
    setup({});
    for (const key of ['linked', 'new', 'updated']) expect(text()).toContain(`sync.result.${key}`);
    expect(text()).not.toContain('psn.result.skipped');
    expect(text()).not.toContain('steam.result.errored');
  });

  it('keeps showing the skipped (per source) and failed games', () => {
    setup({ skipped: 2, errored: 3 });
    expect(text()).toContain('psn.result.skipped');
    expect(text()).toContain('steam.result.errored');
  });
});
