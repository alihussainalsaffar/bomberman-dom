import { createApp, createRouter, createStore, createElement } from './framework/index.js';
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
    label: 'To explode your bombs (Detonator power-up)'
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
    isOpen ? createElement('div', {
      className: 'dialog-backdrop',
      onClick: () => closeControls(routerInstance)
    }) : null,
    createElement(
      'dialog',
      {
        id: 'controls-modal',
        open: isOpen,
        'aria-modal': isOpen ? 'true' : null
      },
      createElement(
        'form',
        { className: 'btn-close' },
        createElement(
          'button',
          {
            type: 'button',
            autofocus: true,
            onClick: () => closeControls(routerInstance)
          },
          'x'
        )
      ),
      createElement(
        'div',
        { className: 'dialog-body' },
        controls.map((control) => createElement(
          'section',
          {},
          createElement('img', {
            src: control.image,
            width: control.width,
            height: control.height,
            alt: control.alt
          }),
          createElement('p', {}, control.label)
        ))
      )
    )
  ];
}

function AppShell({ state, route, router: routerInstance }) {
  const controlsOpen = route?.view === 'controls';

  return createElement(
    'main',
    {
      className: 'app-shell',
      'data-ready': state.ready ? 'true' : 'false'
    },
    createElement('div', { id: 'powerup-bar' }),
    createElement('div', { id: 'bomberman-container' }),
    createElement(
      'div',
      { id: 'game-controls' },
      createElement(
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
