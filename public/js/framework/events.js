// framework/events.js
//
// Custom event handling — deliberately WITHOUT addEventListener.
//
// Handlers are attached through the element's native `on<type>` property and
// tracked per element in a WeakMap. This is the framework's event system: the
// renderer calls bindEvent/unbindEvent as it creates and diffs the virtual DOM.
// Because assigning `el.onclick` replaces any previous handler, a listener can
// never be registered twice, and native bubbling still delivers an event to an
// ancestor's handler — so parent elements can handle events from their children
// (delegation-style) without a single addEventListener call.

const boundHandlers = new WeakMap();

// Attach `handler` for `eventType` (e.g. 'click', 'pointerdown', 'submit',
// 'keydown', 'input') to `element`. Re-binding the same type replaces the
// previous handler.
export function bindEvent(element, eventType, handler) {
  if (!boundHandlers.has(element)) {
    boundHandlers.set(element, {});
  }
  boundHandlers.get(element)[eventType] = handler;
  element['on' + eventType] = handler;
}

// Detach the handler for `eventType` from `element`.
export function unbindEvent(element, eventType) {
  const handlers = boundHandlers.get(element);
  if (!handlers || !(eventType in handlers)) {
    return;
  }
  delete handlers[eventType];
  element['on' + eventType] = null;
}
