import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ActionMenu, ActionMenuItem } from '../../../shared/ui/action-menu';
import { ICONS } from '../../../shared/ui/icons';
import { Skeleton } from '../../../shared/ui/skeleton';
import { BrandLogo } from './brand-logo';
import { PlatformStore } from './platform-store';
import { SyncResult } from './sync-result';

type AccountAction = 'ignored' | 'unlink';

let nextTitleId = 0;

/**
 * One platform account on the Sync page: who is linked and when it last synced, its sync button and menu,
 * and every message about it (errors, notices, a private profile). The way to link it is projected, and
 * shows while no account is linked. A card on web; a row of the shared card on phones.
 */
@Component({
  selector: 'app-account-card',
  imports: [ActionMenu, BrandLogo, LucideDynamicIcon, Skeleton, SyncResult, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  templateUrl: './account-card.html',
})
export class AccountCard {
  protected readonly icons = ICONS;
  protected readonly titleId = `pt-account-title-${++nextTitleId}`;

  private readonly translate = inject(TranslateService);

  readonly store = input.required<PlatformStore>();
  /** Linking failed because the profile is private (PSN only finds out then): show the steps too. */
  readonly linkPrivate = input(false);

  readonly showIgnored = output<void>();
  /** "I've done it, retry" on the private profile steps while there is no account yet. */
  readonly retryLink = output<void>();

  protected readonly showPrivacyHelp = computed(() => this.linkPrivate() || !!this.store().syncResult()?.profilePrivate);
  protected readonly busy = computed(() => this.store().syncing() || this.store().queued());
  protected readonly accountTitle = computed(() => this.store().accountName() ?? this.translate.instant(`${this.store().source}.accountFallback`));

  protected readonly actions = computed<ActionMenuItem<AccountAction>[]>(() => {
    this.translate.currentLang();
    const store = this.store();
    const text = (key: string, params?: Record<string, unknown>) => this.translate.instant(key, params) as string;
    return [
      {
        value: 'ignored',
        label: text('sync.account.showIgnored', { count: store.ignoredTotal() }),
        hint: text('sync.account.showIgnoredHint'),
        disabled: store.ignoredTotal() === 0,
      },
      {
        value: 'unlink',
        label: text('sync.account.unlink', { platform: text(store.nameKey) }),
        hint: text('sync.account.unlinkHint'),
        danger: true,
      },
    ];
  });

  protected run(action: AccountAction): void {
    if (action === 'ignored') this.showIgnored.emit();
    else this.store().confirmingUnlink.set(true);
  }

  protected retry(): void {
    if (this.store().linked()) void this.store().sync();
    else this.retryLink.emit();
  }
}
