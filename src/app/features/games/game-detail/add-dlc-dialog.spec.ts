import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { HttpErrorResponse } from '@angular/common/http';
import { provideTranslateService } from '@ngx-translate/core';
import { Observable, of, throwError } from 'rxjs';
import { Game } from '../../../core/models/game.model';
import { GameService } from '../../../core/services/game.service';
import { ToastService } from '../../../shared/toast/toast.service';
import { Combobox } from '../../../shared/ui/combobox';
import { AddDlcDialog } from './add-dlc-dialog';

function game(id: number, name: string, extra: Partial<Game> = {}): Game {
  return {
    id,
    name,
    developer: 'Mobius',
    publisher: 'Annapurna',
    releaseDate: '2021-09-28',
    category: 'SINGLEPLAYER',
    sagaId: 9,
    sagaName: 'Wilds',
    coverImageUrl: 'https://img.example/cover.jpg',
    reviewStatus: 'CONFIRMED',
    genres: [{ id: 4, name: 'Aventura' }],
    updatedAt: '',
    backlog: false,
    ...extra,
  } as Game;
}

describe('AddDlcDialog', () => {
  const outerWilds = game(1, 'Outer Wilds');
  const echoes = game(2, 'Echoes of the Eye');
  const otherDlc = game(3, 'Valhalla', { parentGameId: 6 });
  const pending = game(4, 'Pending Import', { reviewStatus: 'PENDING_REVIEW' });
  const ragnarok = game(6, 'God of War Ragnarök');
  const hades = game(7, 'Hades');
  const LIBRARY = [outerWilds, echoes, otherDlc, pending, ragnarok, hades];

  let fixture: ComponentFixture<AddDlcDialog>;
  let update: ReturnType<typeof vi.fn>;
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  function setup(result: Observable<Game> = of({ ...echoes, parentGameId: 1 })) {
    update = vi.fn(() => result);
    toast = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideTranslateService(),
        { provide: GameService, useValue: { findAll: () => of(LIBRARY), update } },
        { provide: ToastService, useValue: toast },
      ],
    });
    fixture = TestBed.createComponent(AddDlcDialog);
    fixture.componentRef.setInput('baseGame', outerWilds);
    fixture.detectChanges();
  }

  const combobox = () => fixture.debugElement.query(By.directive(Combobox)).componentInstance as Combobox;
  const button = (label: string) =>
    [...document.querySelectorAll('button')].find((b) => b.textContent?.includes(label)) as HTMLButtonElement;

  afterEach(() => fixture.destroy());

  it('offers library games that can become a DLC: never the base game, a DLC, a pending import or a base with DLCs', () => {
    setup();
    expect(combobox().options().map((o) => o.label)).toEqual(['Echoes of the Eye', 'Hades']);
  });

  it('links the picked game as a DLC keeping the rest of its data, and not before one is picked', () => {
    setup();
    const linked: Game[] = [];
    fixture.componentInstance.linked.subscribe((g) => linked.push(g));
    expect(button('game.dlc.add.link').disabled).toBe(true);

    combobox().selected.set([2]);
    fixture.detectChanges();
    button('game.dlc.add.link').click();

    expect(update).toHaveBeenCalledWith(2, {
      name: 'Echoes of the Eye',
      developer: 'Mobius',
      publisher: 'Annapurna',
      releaseDate: '2021-09-28',
      category: 'SINGLEPLAYER',
      sagaId: 9,
      coverImageUrl: 'https://img.example/cover.jpg',
      genreIds: [4],
      backlog: false,
      parentGameId: 1,
    });
    expect(linked.map((g) => g.id)).toEqual([2]);
    expect(toast.success).toHaveBeenCalled();
  });

  it('explains a refused link and stays open', () => {
    setup(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: { message: 'INVALID_PARENT_GAME', fieldErrors: { parentGameId: 'GAME_HAS_DLCS' } },
          }),
      ),
    );
    const linked: Game[] = [];
    fixture.componentInstance.linked.subscribe((g) => linked.push(g));
    combobox().selected.set([7]);
    fixture.detectChanges();
    button('game.dlc.add.link').click();

    expect(toast.error).toHaveBeenCalled();
    expect(linked).toEqual([]);
  });

  it('asks the page to create a new DLC', () => {
    setup();
    let created = 0;
    fixture.componentInstance.createNew.subscribe(() => created++);
    button('game.dlc.add.createNew').click();
    expect(created).toBe(1);
  });
});
