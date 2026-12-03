import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { NAV_ICONS } from '../shared/icons/nav-icons';

@Component({
  selector: 'app-nav-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      viewBox="0 0 16 16"
      width="16"
      height="16"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path [attr.d]="icons[name()]" />
    </svg>
  `,
  styles: `:host { display: inline-flex; flex: none; color: inherit; }`,
})
export class NavIconComponent {
  readonly name = input.required<string>();
  protected readonly icons = NAV_ICONS;
}
