/**
 * org.gnome.shell enabled-extensions / disabled-extensions after enabling `uuid`: appended to
 * `enabled` when absent, removed from `disabled`. null for a list that does not change.
 */
export function enableExtensionLists(
  enabled: readonly string[],
  disabled: readonly string[],
  uuid: string,
): { enabled: string[] | null; disabled: string[] | null } {
  return {
    enabled: enabled.includes(uuid) ? null : [...enabled, uuid],
    disabled: disabled.includes(uuid) ? disabled.filter(u => u !== uuid) : null,
  };
}
