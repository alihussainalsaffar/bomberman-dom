import { createApp, createRouter, createStore, h } from './framework/index.js';
import { startBombermanGame } from './main.js';

const controls = [
  {
    image: '/images/arrow-keys.png',
    width: 90,
    height: 60,
    alt: 'Arrow keys',
    label: 'To move your player'
  },
  {
    image: '/images/x-key.png',
    width: 60,
    height: 60,
    alt: 'X key',
    label: 'To put any bomb'
  },
  {
    image: '/images/space-key.png',
    width: 60,
    height: 60,
    alt: 'Space key',
    label: 'To explode a bomb'
  },
  {
    image: '/images/s-key.png',
    width: 60,
    height: 60,
    alt: 'S key',
    label: 'To save the game'
  }
];

const store = createStore({ ready: false });
const router = createRouter({
  '/': 'game',
  '/controls': 'controls'
});

function closeControls(routerInstance) {
  routerInstance.navigate('/');
}

function ControlsDialog({ isOpen, router: routerInstance }) {
  return [
    isOpen ? h('div', {
      className: 'dialog-backdrop',
      onClick: () => closeControls(routerInstance)
    }) : null,
    h(
      'dialog',
      {
        id: 'controls-modal',
        open: isOpen,
        'aria-modal': isOpen ? 'true' : null
      },
      h(
        'form',
        { className: 'btn-close' },
        h(
          'button',
          {
            type: 'button',
            autofocus: true,
            onClick: () => closeControls(routerInstance)
          },
          'x'
        )
      ),
      h(
        'div',
        { className: 'dialog-body' },
        controls.map((control) => h(
          'section',
          {},
          h('img', {
            src: control.image,
            width: control.width,
            height: control.height,
            alt: control.alt
          }),
          h('p', {}, control.label)
        ))
      )
    )
  ];
}

function AppShell({ state, route, router: routerInstance }) {
  const controlsOpen = route?.view === 'controls';

  return h(
    'main',
    {
      className: 'app-shell',
      'data-ready': state.ready ? 'true' : 'false'
    },
    h('div', { id: 'powerup-bar' }),
    h('div', { id: 'bomberman-container' }),
    h(
      'div',
      { id: 'game-controls' },
      h(
        'button',
        {
          id: 'open-controls',
          type: 'button',
          onClick: () => routerInstance.navigate('/controls')
        },
        'How to play?'
      )
    ),
    ControlsDialog({ isOpen: controlsOpen, router: routerInstance })
  );
}

router.start();

createApp({
  root: document.querySelector('#app'),
  store,
  router,
  view: AppShell
});

await startBombermanGame();
store.update({ ready: true });
