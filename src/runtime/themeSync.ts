import Gio from 'gi://Gio';
import { syncLibadwaita } from '../adapters/libadwaita.js';
import { applyWrites, currentMode, readSnapshot } from '../adapters/settings.js';
import type { TargetId } from '../lib/catalog.js';
import { effectOfKeyChange, planApply } from '../lib/plan.js';
import { COLOR_SCHEME_KEY, INTERFACE_SCHEMA, LIBADWAITA_ENABLED_KEY, TARGET_IDS, settingsKey } from '../lib/targets.js';

const TAG = '[user-theme-sync]';

/**
 * Applies the active mode's values on start, on each color-scheme change, and when one of this
 * extension's keys that affects the active mode changes.
 */
export class ThemeSync {
  private readonly iface = new Gio.Settings({ schema_id: INTERFACE_SCHEMA });
  private readonly ids: number[] = [];
  private ifaceId = 0;

  constructor(private readonly settings: Gio.Settings) {}

  start(): void {
    this.ifaceId = this.iface.connect(`changed::${COLOR_SCHEME_KEY}`, () => this.apply(TARGET_IDS, true));
    this.ids.push(this.settings.connect('changed', (_s: Gio.Settings, key: string) => {
      const effect = effectOfKeyChange(key, currentMode(this.iface));
      this.apply(effect.targets, effect.libadwaita);
    }));
    this.apply(TARGET_IDS, true);
  }

  stop(): void {
    if (this.ifaceId) this.iface.disconnect(this.ifaceId);
    this.ifaceId = 0;
    for (const id of this.ids.splice(0)) this.settings.disconnect(id);
  }

  private apply(targets: readonly TargetId[], libadwaita: boolean): void {
    const mode = currentMode(this.iface);
    try {
      for (const { write, result } of applyWrites(planApply(mode, readSnapshot(this.settings), targets))) {
        if (result === 'no-schema') console.warn(`${TAG} ${write.target}: schema ${write.schema} not installed; skipped`);
        else if (result === 'written') console.log(`${TAG} ${mode}: ${write.schema} ${write.key}=${write.value}`);
      }
    } catch (e) {
      console.error(`${TAG} apply failed: ${e}`);
    }
    if (!libadwaita) return;
    try {
      const plan = syncLibadwaita(this.settings.get_string(settingsKey('gtk', mode)), this.settings.get_boolean(LIBADWAITA_ENABLED_KEY));
      if (plan.status === 'error') console.error(`${TAG} libadwaita: ${plan.error}`);
      if (plan.conflicts.length > 0) console.warn(`${TAG} libadwaita: not ours, left untouched: ${plan.conflicts.join(', ')}`);
      plan.ops.forEach((op, i) => {
        if (plan.outcomes[i] === 'skipped') console.warn(`${TAG} libadwaita: changed since planning, left untouched: ${op.path}`);
        else if (plan.outcomes[i] === 'done') console.log(`${TAG} libadwaita: ${op.op} ${op.path}${op.op === 'remove' ? '' : ` -> ${op.target}`}`);
      });
    } catch (e) {
      console.error(`${TAG} libadwaita sync failed: ${e}`);
    }
  }
}
