export function createRouter(routes, options = {}) {
  const subscribers = new Set();
  const useHash = options.mode !== 'history';

  const getPath = () => {
    if (useHash) {
      const hash = window.location.hash.replace(/^#/, '');
      return hash || '/';
    }

    return window.location.pathname || '/';
  };

  const router = {
    getPath,

    getParams() {
      const path = getPath();
      return {
        path,
        view: routes[path] || routes['*'] || null
      };
    },

    navigate(path) {
      if (useHash) {
        window.location.hash = path;
        return;
      }

      window.history.pushState({}, '', path);
      router.notify();
    },

    subscribe(listener) {
      subscribers.add(listener);
      return () => subscribers.delete(listener);
    },

    notify() {
      const payload = router.getParams();
      subscribers.forEach((listener) => listener(payload));
    },

    start() {
      const handler = () => router.notify();
      window.addEventListener(useHash ? 'hashchange' : 'popstate', handler);
      router.notify();
      return () => window.removeEventListener(useHash ? 'hashchange' : 'popstate', handler);
    }
  };

  return router;
}
