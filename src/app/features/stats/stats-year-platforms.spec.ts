import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { Subject, of } from 'rxjs';
import { PlatformService } from '../../core/services/platform.service';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';
import { StatsService } from '../../core/services/stats.service';
import { StatsYearPlatforms } from './stats-year-platforms';

describe('Year platforms', () => {
  it("ranks the year's platforms, opening the library on each one within the year", () => {
    const getByPlatform = vi.fn(() =>
      of({
        platforms: [
          { platformId: 1, name: 'PS5', color: null, hours: 10, gameCount: 1, completedRunCount: 1, ratedRunCount: 0, averageRating: null },
          { platformId: 2, name: 'Wii', color: null, hours: 0, gameCount: 1, completedRunCount: 0, ratedRunCount: 0, averageRating: null },
        ],
      }),
    );
    TestBed.configureTestingModule({
      imports: [StatsYearPlatforms],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        { provide: RunFormLauncher, useValue: { saved$: new Subject() } },
        { provide: StatsService, useValue: { getByPlatform } },
        { provide: PlatformService, useValue: { platforms: () => null, load: () => of([]) } },
      ],
    });
    const fixture = TestBed.createComponent(StatsYearPlatforms);
    fixture.componentRef.setInput('year', 2024);
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
    expect(getByPlatform).toHaveBeenLastCalledWith(2024);
    const links = [...(fixture.nativeElement as HTMLElement).querySelectorAll('a[data-bar-link]')].map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/games?platform=1&year=2024&sort=hours']);
  });
});
