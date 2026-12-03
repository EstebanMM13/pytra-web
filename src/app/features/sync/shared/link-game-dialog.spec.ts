import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { Game } from '../../../core/models/game.model';
import { GameService } from '../../../core/services/game.service';
import { Combobox } from '../../../shared/ui/combobox';
import { LinkGameDialog } from './link-game-dialog';

function game(id: number, name: string, reviewStatus: Game['reviewStatus'] = 'CONFIRMED'): Game {
  return { id, name, reviewStatus } as Game;
}

describe('LinkGameDialog', () => {
  let fixture: ComponentFixture<LinkGameDialog>;

  function setup(inputs: Record<string, unknown> = {}) {
    TestBed.configureTestingModule({
      providers: [
        provideTranslateService(),
        {
          provide: GameService,
          useValue: {
            findAll: () =>
              of([game(1, 'Zelda'), game(2, 'The Last of Us Parte I'), game(3, 'The Last of Us Part I', 'PENDING_REVIEW')]),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(LinkGameDialog);
    fixture.componentRef.setInput('titleName', 'The Last of Us Part I');
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
  }

  const combobox = () => fixture.debugElement.query(By.directive(Combobox)).componentInstance as Combobox;
  const saveButtons = () =>
    [...document.querySelectorAll('button')].filter((b) => b.textContent?.includes('sync.link.save')) as HTMLButtonElement[];

  afterEach(() => fixture.destroy());

  it('offers only the library games, by name', () => {
    setup();
    expect(combobox().options().map((o) => o.label)).toEqual(['The Last of Us Parte I', 'Zelda']);
  });

  it('explains that only the play from now on is added', () => {
    setup();
    expect(document.body.textContent).toContain('sync.link.baselineHint');
  });

  it('links the picked game, and not before one is picked', () => {
    setup();
    const linked: number[] = [];
    fixture.componentInstance.link.subscribe((id) => linked.push(id));
    expect(saveButtons().every((b) => b.disabled)).toBe(true);

    combobox().selected.set([2]);
    fixture.detectChanges();
    saveButtons()[0].click();

    expect(linked).toEqual([2]);
  });

  it('shows the error it is given', () => {
    setup({ errorKey: 'sync.link.errors.taken' });
    expect(document.body.querySelector('[role="alert"]')?.textContent).toContain('sync.link.errors.taken');
  });
});
