export function text(value) {
  return {
    type: 'TEXT',
    text: String(value),
    props: {},
    children: []
  };
}

export function createElement(tag, props = {}, ...children) {
  const flatChildren = children
    .flat(Infinity)
    .filter((child) => child !== null && child !== undefined && child !== false);

  return {
    type: 'ELEMENT',
    tag,
    props: props || {},
    children: flatChildren.map((child) => (
      typeof child === 'object' ? child : text(child)
    ))
  };
}
