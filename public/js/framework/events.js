export function createEventSystem() {
  const handlers = new WeakMap();
  const delegatedTypes = new Set();

  return {
    bind(element, eventName, handler) {
      if (!handlers.has(element)) {
        handlers.set(element, {});
      }
      handlers.get(element)[eventName] = handler;
    },

    attachRoot(root) {
      const ensureDelegated = (eventName) => {
        if (delegatedTypes.has(eventName)) {
          return;
        }

        root.addEventListener(eventName, (nativeEvent) => {
          let current = nativeEvent.target;

          while (current && current !== root.parentNode) {
            const elementHandlers = handlers.get(current);

            if (elementHandlers?.[eventName]) {
              elementHandlers[eventName](nativeEvent);

              if (nativeEvent.cancelBubble) {
                break;
              }
            }

            if (current === root) {
              break;
            }
            current = current.parentNode;
          }
        });

        delegatedTypes.add(eventName);
      };

      return { ensureDelegated };
    }
  };
}
