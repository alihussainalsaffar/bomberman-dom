import { AUTO, Game } from '/js/vendor/phaser.esm.js';
import { Boot } from './game/Boot.js';
import { Preloader } from './game/Preloader.js';
import { MainMenu } from './game/scenes/MainMenu.js';
import { ChangeStage } from './game/scenes/ChangeStage.js';
import { Game as BombermanGame } from './game/scenes/Game.js';
const config = {
    type: AUTO,
    width: 1024,
    height: 580,
    parent: 'bomberman-container',
    backgroundColor: '#000000',
    antialias: true,
    physics: {
        default: 'arcade'
        //arcade: { debug: true }
    },
    scene: [Boot, Preloader, MainMenu, ChangeStage, BombermanGame]
};
export default new Game(config);
