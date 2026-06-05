export function createStore(initialState) {
  let state = structuredClone(initialState);
  const subscribers = new Set();

  return {
    getState() {
      return state;
    },

    setState(updater) {
      state = typeof updater === 'function' ? updater(state) : updater;
      subscribers.forEach((listener) => listener(state));
    },

    update(patch) {
      state = {
        ...state,
        ...(typeof patch === 'function' ? patch(state) : patch)
      };
      subscribers.forEach((listener) => listener(state));
    },

    subscribe(listener) {
      subscribers.add(listener);
      return () => subscribers.delete(listener);
    }
  };
}
