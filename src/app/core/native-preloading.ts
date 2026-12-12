import { Injectable } from '@angular/core';
import { PreloadingStrategy, Route } from '@angular/router';
import { Observable, of } from 'rxjs';
import { isNativePlatform } from './native-platform';

/**
 * Router preloading. In the native shell every lazy page is fetched once the first page has loaded:
 * its chunks ship inside the APK, so preloading costs no network and a tap opens the page without
 * waiting for its code. On the web nothing is preloaded, to keep mobile data for what is opened.
 */
@Injectable({ providedIn: 'root', useFactory: () => new NativePreloading() })
export class NativePreloading implements PreloadingStrategy {
  constructor(private readonly isNative: () => boolean = isNativePlatform) {}

  preload(_route: Route, load: () => Observable<unknown>): Observable<unknown> {
    return this.isNative() ? load() : of(null);
  }
}
