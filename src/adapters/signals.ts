import type GObject from 'gi://GObject';

/** Signal handlers on objects that outlive their user; `disconnectAll()` removes every one. */
export class SignalConnections {
  private readonly handlers: [GObject.Object, number][] = [];

  /** Records handler `id`, returned by `object.connect(...)`. */
  add(object: GObject.Object, id: number): void {
    this.handlers.push([object, id]);
  }

  disconnectAll(): void {
    for (const [object, id] of this.handlers.splice(0)) object.disconnect(id);
  }
}
