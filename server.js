const http = require('http');
const express = require('express');
const app = express();
const server = http.createServer(app);
const { Server } = require("socket.io");
const io = new Server(server);

let waitingPlayer = null;
let rooms = {};

function createEmptyBoard() {
  return Array(9).fill("");
}

function checkWinner(board) {
  const wins = [
    [0,1,2],[3,4,5],[6,7,8],
    [0,3,6],[1,4,7],[2,5,8],
    [0,4,8],[2,4,6]
  ];
  for (const [a,b,c] of wins) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) return board[a];
  }
  if (board.every(cell => cell)) return "draw";
  return null;
}

io.on('connection', (socket) => {
  if (waitingPlayer) {
    // Start a new game room
    let room = socket.id + "#" + waitingPlayer.id;
    let board = createEmptyBoard();
    let turn = "O";
    rooms[room] = { board, turn, players: { "O": waitingPlayer, "X": socket } };
    waitingPlayer.join(room);
    socket.join(room);
    waitingPlayer.emit('init', 'O');
    socket.emit('init', 'X');
    io.to(room).emit('update', { board, turn, winner: null });
    waitingPlayer = null;
  } else {
    waitingPlayer = socket;
    socket.emit('wait', "Waiting for another player to join...");
  }

  socket.on('move', (idx) => {
    // Find which room the socket is in
    let roomName = Object.keys(rooms).find(
      room => rooms[room].players.O.id === socket.id || rooms[room].players.X.id === socket.id
    );
    if (!roomName) return;
    let { board, turn, players } = rooms[roomName];
    let symbol = (players.O.id === socket.id) ? "O" : "X";
    if (turn !== symbol || board[idx]) return;
    board[idx] = symbol;
    let winner = checkWinner(board);
    let nextTurn = winner ? turn : (turn === "O" ? "X" : "O");
    io.to(roomName).emit('update', { board, turn: nextTurn, winner });
    if (winner) delete rooms[roomName];
    else rooms[roomName].turn = nextTurn;
  });

  socket.on('disconnect', () => {
    if (waitingPlayer && waitingPlayer.id === socket.id) waitingPlayer = null;
    // Remove player from their room if any
    for (let room in rooms) {
      const { players } = rooms[room];
      if (players.O.id === socket.id || players.X.id === socket.id) {
        io.to(room).emit('wait', 'Opponent left. Refresh to find new match.');
        delete rooms[room];
      }
    }
  });
});

app.use(express.static('.')); // serve files (index.html) from cwd

server.listen(3000, () => {
  console.log('Server listening on *:3000');
});
