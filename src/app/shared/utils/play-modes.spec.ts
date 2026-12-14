import { mergePlayModes } from './play-modes';

describe('mergePlayModes', () => {
  it('lists each game once, summing a hybrid game runs and online hours, most hours first', () => {
    const merged = mergePlayModes(
      [
        { gameId: 1, gameName: 'Story', totalHours: 40 },
        { gameId: 2, gameName: 'Hybrid', totalHours: 10 },
      ],
      [
        { gameId: 3, gameName: 'Arena', totalHours: 30 },
        { gameId: 2, gameName: 'Hybrid', totalHours: 35 },
      ],
    );
    expect(merged.map((g) => [g.gameName, g.totalHours])).toEqual([
      ['Hybrid', 45],
      ['Story', 40],
      ['Arena', 30],
    ]);
  });

  it('keeps the single player order on ties and never changes its inputs', () => {
    const single = [{ gameId: 1, gameName: 'A', totalHours: 5 }];
    const merged = mergePlayModes(single, [{ gameId: 2, gameName: 'B', totalHours: 5 }]);
    expect(merged.map((g) => g.gameName)).toEqual(['A', 'B']);
    expect(single[0].totalHours).toBe(5);
  });
});
