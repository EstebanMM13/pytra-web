import { Route } from '@angular/router';
import { firstValueFrom, of, toArray } from 'rxjs';
import { NativePreloading } from './native-preloading';

describe('NativePreloading', () => {
  it('preloads every lazy route inside the native shell', async () => {
    const load = vi.fn(() => of('loaded'));
    const result = await firstValueFrom(new NativePreloading(() => true).preload({} as Route, load).pipe(toArray()));
    expect(load).toHaveBeenCalledOnce();
    expect(result).toEqual(['loaded']);
  });

  it('loads nothing ahead on the web', async () => {
    const load = vi.fn(() => of('loaded'));
    const result = await firstValueFrom(new NativePreloading(() => false).preload({} as Route, load).pipe(toArray()));
    expect(load).not.toHaveBeenCalled();
    expect(result).toEqual([null]);
  });
});
