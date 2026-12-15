import test from 'node:test';
import assert from 'node:assert/strict';
import {createChess,playChess,chessView} from '../scripts/games/chess.js';

function sequence(moves) {
  return moves.split(' ').reduce((s,m)=>playChess(s,s.turn,m),createChess());
}

test('standard start and move generation',()=>{
  const s=createChess('black');
  assert.equal(s.turn,'model');
  assert.throws(()=>playChess(s,'human','e2e4'));
  assert.throws(()=>playChess(s,'model','e2e5'));
  function count(game,depth) {
    const legal=chessView(game).legal;
    if (depth===1) return legal.length;
    return legal.reduce((n,m)=>n+count(playChess(game,game.turn,m),depth-1),0);
  }
  assert.deepEqual([1,2,3].map(d=>count(s,d)),[20,400,8902]);
});

test('mate ends the game and check cannot be ignored',()=>{
  const mate=sequence('f2f3 e7e5 g2g4 d8h4');
  assert.equal(mate.winner,'model');
  assert.equal(mate.reason,'mate');
  assert.throws(()=>playChess(mate,'human','b2b4'));
  const check=sequence('e2e4 d7d5 f1b5');
  assert.equal(check.inCheck,true);
  assert.throws(()=>playChess(check,'model','a7a5'));
});

test('en passant is temporary, castling moves both pieces',()=>{
  const ep=sequence('e2e4 a7a6 e4e5 d7d5');
  assert.equal(playChess(ep,'human','e5d6').board[35],'.');
  assert.throws(()=>sequence('e2e4 a7a6 e4e5 d7d5 a2a3 a6a5 e5d6'));
  const castle=sequence('e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 O-O');
  assert.equal(castle.board.slice(4,8),'.RK.');
  assert.equal(castle.castles,'kq');
});

test('underpromotion and draw by repetition',()=>{
  const s=sequence('a2a4 h7h5 a4a5 h5h4 a5a6 h4h3 a6b7 h3g2 b7a8n');
  assert.equal(s.board[56],'N');
  const repeated=sequence('g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8');
  assert.equal(repeated.reason,'repetition');
  assert.equal(repeated.winner,null);
});
test('stalemate, dead material and 50 moves',()=>{
  function end(pieces,uci,halfmove=0) {
    const board=Array(64).fill('.');
    for(const [i,p] of Object.entries(pieces)) board[i]=p;
    return playChess({...createChess(),board:board.join(''),castles:'',halfmove},'human',uci).reason;
  }
  assert.equal(end({56:'k',42:'K',33:'Q'},'b5b6'),'stalemate');
  assert.equal(end({56:'k',42:'K',33:'B',40:'r'},'b5a6'),'material');
  assert.equal(end({56:'k',42:'K',33:'R'},'b5b6',99),'fifty');
});
