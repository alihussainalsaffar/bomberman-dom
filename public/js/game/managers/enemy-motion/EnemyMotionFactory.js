// Managers
import { FirstLevelEnemyMotion } from './FirstLevelEnemyMotion.js';
import { SecondLevelEnemyMotion } from './SecondLevelEnemyMotion.js';
// Enums
import { ENEMY_MOTION_ENUM } from '../../common/enums/EnemyMotionEnum.js';
/**
 * This method is a little factory to return a new instance of a EnemyMotion class
 */
export class EnemyMotionFactory {
    static getInstance({ type, player, enemyBody }) {
        switch (type) {
            case ENEMY_MOTION_ENUM.FIRST_LEVEL:
                return new FirstLevelEnemyMotion(player, enemyBody);
            case ENEMY_MOTION_ENUM.SECOND_LEVEL:
                return new SecondLevelEnemyMotion(player, enemyBody);
            default:
                break;
        }
    }
}
