import { Injectable, computed, inject, signal } from '@angular/core';
import { TokenStorageService } from '../../core/services/token-storage.service';

/**
 * The guided tour of the demo account (DemoTour, mounted by App while `active`). It starts on every entry
 * through the login's demo button and again from the demo banner; it never outlives the demo session.
 */
@Injectable({ providedIn: 'root' })
export class DemoTourService {
  private readonly isDemo = inject(TokenStorageService).isDemo;
  private readonly started = signal(false);

  readonly active = computed(() => this.started() && this.isDemo());

  start(): void {
    this.started.set(true);
  }

  stop(): void {
    this.started.set(false);
  }
}
