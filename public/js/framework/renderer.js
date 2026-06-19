import { createEventSystem } from './events.js';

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

function setAttribute(element, key, value, eventTools) {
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

  if (key.startsWith('on') && typeof value === 'function') {
    const eventName = key.slice(2).toLowerCase();
    eventTools.ensureDelegated(eventName);
    eventTools.system.bind(element, eventName, value);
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

function createRealNode(vnode, eventTools) {
  if (vnode.type === 'TEXT') {
    return document.createTextNode(vnode.text);
  }

  const element = document.createElement(vnode.tag);
  Object.entries(vnode.props || {}).forEach(([key, value]) => {
    setAttribute(element, key, value, eventTools);
  });

  (vnode.children || []).forEach((child) => {
    element.appendChild(createRealNode(child, eventTools));
  });

  return element;
}

function changed(a, b) {
  return typeof a !== typeof b ||
    a?.type !== b?.type ||
    (a?.type === 'TEXT' && a?.text !== b?.text) ||
    a?.tag !== b?.tag;
}

function updateAttributes(element, newProps, oldProps, eventTools) {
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

    setAttribute(element, key, nextValue, eventTools);
  });
}

function patch(parent, newNode, oldNode, index, eventTools) {
  if (newNode === oldNode) {
    return;
  }

  const existing = parent.childNodes[index];

  if (!oldNode) {
    parent.appendChild(createRealNode(newNode, eventTools));
    return;
  }

  if (!newNode) {
    if (existing) {
      parent.removeChild(existing);
    }
    return;
  }

  if (changed(newNode, oldNode)) {
    parent.replaceChild(createRealNode(newNode, eventTools), existing);
    return;
  }

  if (newNode.type === 'TEXT') {
    if (newNode.text !== oldNode.text) {
      existing.textContent = newNode.text;
    }
    return;
  }

  updateAttributes(existing, newNode.props, oldNode.props, eventTools);

  const sharedLength = Math.min(newNode.children.length, oldNode.children.length);

  for (let childIndex = 0; childIndex < sharedLength; childIndex++) {
    patch(
      existing,
      newNode.children[childIndex],
      oldNode.children[childIndex],
      childIndex,
      eventTools
    );
  }

  for (let childIndex = sharedLength; childIndex < newNode.children.length; childIndex++) {
    patch(existing, newNode.children[childIndex], undefined, childIndex, eventTools);
  }

  for (let childIndex = oldNode.children.length - 1; childIndex >= newNode.children.length; childIndex--) {
    patch(existing, undefined, oldNode.children[childIndex], childIndex, eventTools);
  }
}

export function createApp({ root, view, store, router }) {
  const eventSystem = createEventSystem();
  const rootEvents = eventSystem.attachRoot(root);
  const eventTools = { ...rootEvents, system: eventSystem };
  let currentTree = null;

  const render = () => {
    const nextTree = view({
      state: store?.getState?.(),
      route: router?.getParams?.(),
      store,
      router
    });

    patch(root, nextTree, currentTree, 0, eventTools);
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
