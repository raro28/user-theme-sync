import Gio from 'gi://Gio';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import { modeThemes, syncLibadwaita } from '../adapters/libadwaita.js';
import { applyWrites, currentMode, readSnapshot } from '../adapters/settings.js';
import type { TargetId } from '../lib/catalog.js';
import { EXTENSION_STATE } from '../lib/extensions.js';
import type { OverrideOp } from '../lib/libadwaita.js';
import { effectOfKeyChange, planApply, splitDeferred } from '../lib/plan.js';
import { COLOR_SCHEME_KEY, INTERFACE_SCHEMA, LIBADWAITA_ENABLED_KEY, TARGET_IDS, USER_THEME_UUID, settingsKey } from '../lib/targets.js';

const TAG = '[user-theme-sync]';

/** `Main.sessionMode.isLocked`; @girs/gnome-shell 51's SessionMode fields interface does not merge into the generic class. */
const isLocked = (): boolean => (Main.sessionMode as unknown as { isLocked: boolean }).isLocked;

/** Log text for a completed override op. */
function opSummary(op: OverrideOp): string {
  if (op.op !== 'write-mode') return `${op.op} ${op.path}`;
  return `${op.op} ${op.path}: ${op.themed ? op.theme : `stock Adwaita (${op.theme || 'no theme'} has no gtk-4.0/gtk.css)`}`;
}

/** User Themes is loaded and its state is ACTIVE (its `changed::name` handler has live settings). */
function userThemesActive(): boolean {
  const ext = Main.extensionManager.lookup(USER_THEME_UUID) as { state: number } | undefined;
  return ext?.state === EXTENSION_STATE.ACTIVE;
}

/**
 * Applies the active mode's values on start, on each color-scheme change, and when one of this
 * extension's keys that affects the active mode changes. The shell target is deferred while the
 * screen is locked or User Themes is not ACTIVE; it is applied for the then-active mode once
 * User Themes is ACTIVE and the screen is unlocked. The libadwaita override covers both modes, so
 * it is synced on start and on a change of its keys only.
 */
export class ThemeSync {
  private readonly iface = new Gio.Settings({ schema_id: INTERFACE_SCHEMA });
  private readonly ids: number[] = [];
  private ifaceId = 0;
  private sessionId = 0;
  private extStateId = 0;
  private readonly deferred = new Set<TargetId>();

  constructor(private readonly settings: Gio.Settings) {}

  start(): void {
    this.ifaceId = this.iface.connect(`changed::${COLOR_SCHEME_KEY}`, () => this.apply(TARGET_IDS, false));
    this.ids.push(this.settings.connect('changed', (_s: Gio.Settings, key: string) => {
      const effect = effectOfKeyChange(key, currentMode(this.iface));
      this.apply(effect.targets, effect.libadwaita);
    }));
    this.sessionId = Main.sessionMode.connect('updated', () => this.flushDeferred());
    this.extStateId = Main.extensionManager.connect('extension-state-changed', (_m, ext) => {
      if (ext.uuid === USER_THEME_UUID) this.flushDeferred();
    });
    this.apply(TARGET_IDS, true);
  }

  stop(): void {
    if (this.ifaceId) this.iface.disconnect(this.ifaceId);
    this.ifaceId = 0;
    if (this.sessionId) Main.sessionMode.disconnect(this.sessionId);
    this.sessionId = 0;
    if (this.extStateId) Main.extensionManager.disconnect(this.extStateId);
    this.extStateId = 0;
    this.deferred.clear();
    for (const id of this.ids.splice(0)) this.settings.disconnect(id);
  }

  private holdShell(): boolean {
    return isLocked() || !userThemesActive();
  }

  private flushDeferred(): void {
    if (this.deferred.size === 0 || this.holdShell()) return;
    const targets = [...this.deferred];
    this.deferred.clear();
    this.apply(targets, false);
  }

  private apply(targets: readonly TargetId[], libadwaita: boolean): void {
    const mode = currentMode(this.iface);
    try {
      const { now, deferred } = splitDeferred(targets, targets.some(t => t === 'shell') && this.holdShell());
      // A disabled target has nothing to write; enabling it re-applies it (effectOfKeyChange).
      for (const t of deferred) {
        if (this.deferred.has(t) || !this.settings.get_boolean(settingsKey(t, 'enabled'))) continue;
        console.log(`${TAG} ${t}: deferred until unlocked and User Themes is active`);
        this.deferred.add(t);
      }
      for (const { write, result } of applyWrites(planApply(mode, readSnapshot(this.settings), now))) {
        if (result === 'no-schema') console.warn(`${TAG} ${write.target}: schema ${write.schema} not installed; skipped`);
        else if (result === 'written') console.log(`${TAG} ${mode}: ${write.schema} ${write.key}=${write.value}`);
      }
    } catch (e) {
      console.error(`${TAG} apply failed: ${e}`);
    }
    if (!libadwaita) return;
    try {
      const plan = syncLibadwaita(modeThemes(this.settings), this.settings.get_boolean(LIBADWAITA_ENABLED_KEY));
      if (plan.status === 'error') console.error(`${TAG} libadwaita: ${plan.error}`);
      if (plan.conflicts.length > 0) console.warn(`${TAG} libadwaita: not ours, left untouched: ${plan.conflicts.join(', ')}`);
      plan.ops.forEach((op, i) => {
        if (plan.outcomes[i] === 'skipped') console.warn(`${TAG} libadwaita: changed since planning, left untouched: ${op.path}`);
        else if (plan.outcomes[i] === 'done') console.log(`${TAG} libadwaita: ${opSummary(op)}`);
      });
    } catch (e) {
      console.error(`${TAG} libadwaita sync failed: ${e}`);
    }
  }
}
