// Enums
import { GAME_STAGE_ENUM } from '../enums/GameStageEnum.js';
import { GAME_STATUS_ENUM } from '../enums/GameStatusEnum.js';
export const PLAYER_STARTING_LIVES = 3;
/**
 * Feel free to play with this data, this parameters will be loaded in the first match
 * @returns
 */
const getInitialGameStage = () => {
    return {
        stage: GAME_STAGE_ENUM.ONE,
        lives: PLAYER_STARTING_LIVES,
        time: 200,
        status: GAME_STATUS_ENUM.START,
        totalScore: 0,
        stageScore: 0,
        powerUps: [],
        map: null
    };
};
export default getInitialGameStage;
