// Event handling without addEventListener: handlers go on the element's
// native on<type> property and are tracked per element in a WeakMap.

const boundHandlers = new WeakMap();

// Binding the same type again just replaces the old handler.
export function bindEvent(element, eventType, handler) {
  if (!boundHandlers.has(element)) {
    boundHandlers.set(element, {});
  }
  boundHandlers.get(element)[eventType] = handler;
  element['on' + eventType] = handler;
}

export function unbindEvent(element, eventType) {
  const handlers = boundHandlers.get(element);
  if (!handlers || !(eventType in handlers)) {
    return;
  }
  delete handlers[eventType];
  element['on' + eventType] = null;
}
