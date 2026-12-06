import { ChangeDetectionStrategy, booleanAttribute, Component, computed, input } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { ExperienceStatus } from '../../core/models/experience.model';
import { ICONS } from './icons';

export const STATUS_TONES: Record<ExperienceStatus, { pill: string; dot: string; icon: string }> = {
  EN_CURSO: { pill: 'bg-brand-tint text-brand-lighter', dot: 'bg-brand-lighter', icon: 'text-brand-lighter' },
  COMPLETADO: { pill: 'bg-success-bg text-success', dot: 'bg-success', icon: 'text-success' },
  ABANDONADO: { pill: 'bg-danger-bg text-danger', dot: 'bg-danger', icon: 'text-danger' },
  PROBADO: { pill: 'bg-tried-bg text-tried', dot: 'bg-tried', icon: 'text-tried' },
};

export const STATUS_ICONS = {
  EN_CURSO: ICONS.circlePlay,
  COMPLETADO: ICONS.circleCheck,
  ABANDONADO: ICONS.circleX,
  PROBADO: ICONS.circleEye,
} as const satisfies Record<ExperienceStatus, unknown>;

/**
 * Run status as a rounded pill, as an 8px dot (`dot`) for dense mobile lists, or as its status icon
 * (`icon`, `iconSize` px) where only the mark fits, like the library posters.
 */
@Component({
  selector: 'app-status-pill',
  imports: [LucideDynamicIcon, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex items-center' },
  template: `
    @if (icon()) {
      <span
        class="grid place-items-center"
        [class]="tone().icon"
        role="img"
        [attr.aria-label]="'status.' + status() | translate"
        [title]="'status.' + status() | translate"
        data-status-icon
        ><svg [lucideIcon]="statusIcon()" [size]="iconSize()" aria-hidden="true"></svg
      ></span>
    } @else if (dot()) {
      <span
        class="size-2 rounded-full"
        [class]="tone().dot"
        role="img"
        [attr.aria-label]="'status.' + status() | translate"
      ></span>
    } @else {
      <span class="rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap" [class]="tone().pill">
        {{ 'status.' + status() | translate }}
      </span>
    }
  `,
})
export class StatusPill {
  readonly status = input.required<ExperienceStatus>();
  readonly dot = input(false, { transform: booleanAttribute });
  readonly icon = input(false, { transform: booleanAttribute });
  readonly iconSize = input(14);
  protected readonly tone = computed(() => STATUS_TONES[this.status()]);
  protected readonly statusIcon = computed(() => STATUS_ICONS[this.status()]);
}
