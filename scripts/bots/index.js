import {chooseDurak} from './durak.js';
import {chooseBattleship} from './battleship.js';
import {chooseChess} from './chess.js';

import {chooseTicTacToe} from './tic-tac-toe.js';
export const strategies = Object.freeze({durak:chooseDurak,battleship:chooseBattleship,chess:chooseChess,ticTacToe:chooseTicTacToe});
