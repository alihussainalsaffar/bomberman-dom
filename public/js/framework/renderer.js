import { bindEvent, unbindEvent } from './events.js';

function applyStyle(element, nextStyle, previousStyle = {}) {
  if (typeof nextStyle === 'string') {
    element.setAttribute('style', nextStyle);
    return;
  }

  if (!nextStyle || typeof nextStyle !== 'object') {
    element.removeAttribute('style');
    return;
  }

  if (previousStyle && typeof previousStyle === 'object') {
    for (const key of Object.keys(previousStyle)) {
      if (!(key in nextStyle)) {
        element.style[key] = '';
      }
    }
  }

  for (const [key, value] of Object.entries(nextStyle)) {
    element.style[key] = value === null || value === undefined ? '' : String(value);
  }
}

function setAttribute(element, key, value) {
  if (key === 'className') {
    if (value === false || value === null || value === undefined) {
      element.removeAttribute('class');
      return;
    }
    element.setAttribute('class', value);
    return;
  }

  if (key === 'style') {
    applyStyle(element, value);
    return;
  }

  if (key === 'value') {
    element.value = value ?? '';
    return;
  }

  if (key === 'checked') {
    element.checked = Boolean(value);
    return;
  }

  if (key === 'selected') {
    element.selected = Boolean(value);
    return;
  }

  // Event props (onClick, onPointerdown, onSubmit, …) are handled by the
  // framework's event system (native on* properties, no addEventListener).
  if (key.startsWith('on')) {
    const eventType = key.slice(2).toLowerCase();
    if (typeof value === 'function') {
      bindEvent(element, eventType, value);
    } else {
      unbindEvent(element, eventType);
    }
    return;
  }

  if (value === false || value === null || value === undefined) {
    element.removeAttribute(key);
    return;
  }

  if (value === true) {
    element.setAttribute(key, '');
    return;
  }

  element.setAttribute(key, value);
}

function createRealNode(vnode) {
  if (vnode.type === 'TEXT') {
    return document.createTextNode(vnode.text);
  }

  const element = document.createElement(vnode.tag);
  Object.entries(vnode.props || {}).forEach(([key, value]) => {
    setAttribute(element, key, value);
  });

  (vnode.children || []).forEach((child) => {
    element.appendChild(createRealNode(child));
  });

  return element;
}

function changed(a, b) {
  return typeof a !== typeof b ||
    a?.type !== b?.type ||
    (a?.type === 'TEXT' && a?.text !== b?.text) ||
    a?.tag !== b?.tag;
}

function updateAttributes(element, newProps, oldProps) {
  const keys = new Set([
    ...Object.keys(newProps || {}),
    ...Object.keys(oldProps || {})
  ]);

  keys.forEach((key) => {
    const nextValue = newProps?.[key];
    const prevValue = oldProps?.[key];

    if (nextValue === prevValue) {
      return;
    }

    if (key === 'style') {
      applyStyle(element, nextValue, prevValue);
      return;
    }

    setAttribute(element, key, nextValue);
  });
}

function patch(parent, newNode, oldNode, index) {
  if (newNode === oldNode) {
    return;
  }

  const existing = parent.childNodes[index];

  if (!oldNode) {
    parent.appendChild(createRealNode(newNode));
    return;
  }

  if (!newNode) {
    if (existing) {
      parent.removeChild(existing);
    }
    return;
  }

  if (changed(newNode, oldNode)) {
    parent.replaceChild(createRealNode(newNode), existing);
    return;
  }

  if (newNode.type === 'TEXT') {
    if (newNode.text !== oldNode.text) {
      existing.textContent = newNode.text;
    }
    return;
  }

  updateAttributes(existing, newNode.props, oldNode.props);

  const sharedLength = Math.min(newNode.children.length, oldNode.children.length);

  for (let childIndex = 0; childIndex < sharedLength; childIndex++) {
    patch(existing, newNode.children[childIndex], oldNode.children[childIndex], childIndex);
  }

  for (let childIndex = sharedLength; childIndex < newNode.children.length; childIndex++) {
    patch(existing, newNode.children[childIndex], undefined, childIndex);
  }

  for (let childIndex = oldNode.children.length - 1; childIndex >= newNode.children.length; childIndex--) {
    patch(existing, undefined, oldNode.children[childIndex], childIndex);
  }
}

export function createApp({ root, view, store, router }) {
  let currentTree = null;

  const render = () => {
    const nextTree = view({
      state: store?.getState?.(),
      route: router?.getParams?.(),
      store,
      router
    });

    patch(root, nextTree, currentTree, 0);
    currentTree = nextTree;
  };

  const cleanups = [];

  if (store?.subscribe) {
    cleanups.push(store.subscribe(render));
  }

  if (router?.subscribe) {
    cleanups.push(router.subscribe(render));
  }

  render();

  return {
    render,

    destroy() {
      cleanups.forEach((cleanup) => cleanup());
      root.innerHTML = '';
    }
  };
}
