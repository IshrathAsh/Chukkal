const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const os = require('os');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

const PORT = process.env.PORT || 3000;

// --- Constants ---
const MAX_NICKNAME_LENGTH = 15;
const DEFAULT_DOTS_GRID_SIZE = 4;
const MIN_GRID_SIZE = 2;
const MAX_GRID_SIZE = 8;
const DEFAULT_PLAYER_COLOR = '#3b82f6'; // blue
const DEFAULT_GUEST_COLOR = '#10b981'; // emerald
const MAX_PLAYERS = 4;

// Serve static files from 'public' directory
app.use(express.static(path.join(__dirname, 'public')));

// Store active game rooms
// Key: roomCode (4-letter uppercase string)
// Value: { id, players: [], gridSize, lines: {}, boxes: {}, turnIndex, status }
const rooms = new Map();

// Helper to generate a unique room code
function generateRoomCode() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let code = '';
  do {
    code = '';
    for (let i = 0; i < 4; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
  } while (rooms.has(code));
  return code;
}

// Helper to get local network IP addresses
function getLocalIPs() {
  const interfaces = os.networkInterfaces();
  const addresses = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      // Skip internal (loopback) and non-IPv4 addresses
      if ((iface.family === 'IPv4' || iface.family === 4) && !iface.internal) {
        addresses.push({
          name: name.toLowerCase(),
          address: iface.address
        });
      }
    }
  }

  // Sort interfaces to prioritize physical WiFi and Ethernet over virtual ones
  // Common physical names: wlan, wlo, wifi, en, eth, em
  // Common virtual names: lo, docker, br-, veth, vbox, virbr
  addresses.sort((a, b) => {
    const isPhysical = (name) => {
      return name.startsWith('wl') || name.startsWith('en') || name.startsWith('et') || name.startsWith('em') || name.includes('wifi');
    };
    const isVirtual = (name) => {
      return name.startsWith('lo') || name.includes('docker') || name.startsWith('br-') || name.startsWith('veth') || name.includes('vbox') || name.includes('virtual') || name.includes('vmnet');
    };

    const aPhys = isPhysical(a.name);
    const bPhys = isPhysical(b.name);
    const aVirt = isVirtual(a.name);
    const bVirt = isVirtual(b.name);

    if (aPhys && !bPhys) return -1;
    if (!aPhys && bPhys) return 1;
    if (aVirt && !bVirt) return 1;
    if (!aVirt && bVirt) return -1;
    return 0;
  });

  return addresses.map(item => item.address);
}

// --- TAPATAN SUBGAME HELPER VARIABLES & FUNCTIONS ---
const TAPATAN_WIN_PATTERNS_STD = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], // Rows
  [0, 3, 6], [1, 4, 7], [2, 5, 8], // Columns
  [0, 4, 8], [2, 4, 6]             // Diagonals
];

const TAPATAN_WIN_PATTERNS_HARD = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], // Rows
  [0, 3, 6], [1, 4, 7], [2, 5, 8]  // Columns
];

const TAPATAN_ADJACENCY_STD = {
  0: [1, 3, 4],
  1: [0, 2, 4],
  2: [1, 5, 4],
  3: [0, 6, 4],
  4: [0, 1, 2, 3, 5, 6, 7, 8],
  5: [2, 8, 4],
  6: [3, 7, 4],
  7: [6, 8, 4],
  8: [5, 7, 4]
};

const TAPATAN_ADJACENCY_HARD = {
  0: [1, 3],
  1: [0, 2, 4],
  2: [1, 5],
  3: [0, 6, 4],
  4: [1, 3, 5, 7],
  5: [2, 8, 4],
  6: [3, 7],
  7: [6, 8, 4],
  8: [5, 7]
};

function checkTapatanWin(board, allowDiagonals) {
  const patterns = allowDiagonals ? TAPATAN_WIN_PATTERNS_STD : TAPATAN_WIN_PATTERNS_HARD;
  for (const pattern of patterns) {
    const [a, b, c] = pattern;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a]; // Returns the winner's playerId
    }
  }
  return null;
}

function areAdjacent(a, b, allowDiagonals) {
  const adjacency = allowDiagonals ? TAPATAN_ADJACENCY_STD : TAPATAN_ADJACENCY_HARD;
  return adjacency[a] && adjacency[a].includes(Number(b));
}

function handleTapatanWin(room, winnerId) {
  room.status = 'finished';
  const winner = room.players.find(p => p.id === winnerId);
  if (winner) {
    winner.score = 1;
  }
  io.to(room.code).emit('gameFinished', room);
  console.log(`Tapatan game finished in room ${room.code}. Winner: ${winner ? winner.name : 'Unknown'}`);
}

// Websocket logic
io.on('connection', (socket) => {
  console.log(`Socket connected: ${socket.id}`);

  // Track the room and nickname of this socket
  let currentRoomCode = null;
  let nickname = null;

  // Create a new room
  socket.on('createRoom', ({ name, color, mode }) => {
    nickname = (name || 'Anonymous').substring(0, MAX_NICKNAME_LENGTH);
    const roomCode = generateRoomCode();
    
    const room = {
      code: roomCode,
      hostId: socket.id,
      players: [
        {
          id: socket.id,
          name: nickname,
          color: color || DEFAULT_PLAYER_COLOR,
          score: 0,
          isHost: true
        }
      ],
      gridSize: DEFAULT_DOTS_GRID_SIZE,
      gameMode: mode === 'tapatan' ? 'tapatan' : 'dots', // dots or tapatan
      tapatanBoard: null,
      tapatanPlaced: null,
      tapatanDiagonals: true,
      lines: {},   // key: "h-r-c" or "v-r-c", value: playerId
      boxes: {},   // key: "r-c", value: { playerId, color }
      turnIndex: 0,
      status: 'lobby', // lobby, playing, finished
      serverIPs: getLocalIPs()
    };

    rooms.set(roomCode, room);
    currentRoomCode = roomCode;
    socket.join(roomCode);

    socket.emit('roomCreated', room);
    console.log(`Room ${roomCode} created by host ${nickname} (${socket.id})`);
  });

  // Join an existing room
  socket.on('joinRoom', ({ roomCode, name, color }) => {
    const code = roomCode ? roomCode.toUpperCase() : '';
    const room = rooms.get(code);

    if (!room) {
      socket.emit('errorMsg', 'Room not found. Check the room code.');
      return;
    }

    if (room.status !== 'lobby') {
      socket.emit('errorMsg', 'Game has already started in this room.');
      return;
    }

    if (room.players.length >= MAX_PLAYERS) {
      socket.emit('errorMsg', `Room is full (max ${MAX_PLAYERS} players).`);
      return;
    }

    nickname = (name || `Guest ${room.players.length + 1}`).substring(0, MAX_NICKNAME_LENGTH);
    const newPlayer = {
      id: socket.id,
      name: nickname,
      color: color || DEFAULT_GUEST_COLOR,
      score: 0,
      isHost: false
    };

    room.players.push(newPlayer);
    currentRoomCode = code;
    socket.join(code);

    io.to(code).emit('playerJoined', room);
    console.log(`Player ${nickname} joined room ${code}`);
  });

  // Update grid size (Host only)
  socket.on('updateGridSize', ({ size }) => {
    const room = rooms.get(currentRoomCode);
    if (!room || room.hostId !== socket.id || room.status !== 'lobby') return;

    // Validate size (between 2 and 8)
    const validSize = Math.max(MIN_GRID_SIZE, Math.min(MAX_GRID_SIZE, size));
    room.gridSize = validSize;

    io.to(currentRoomCode).emit('gridSizeUpdated', { gridSize: validSize });
  });

  // Update game mode (Host only)
  socket.on('selectGameMode', ({ mode }) => {
    const room = rooms.get(currentRoomCode);
    if (!room || room.hostId !== socket.id || room.status !== 'lobby') return;
    if (mode !== 'dots' && mode !== 'tapatan') return;

    room.gameMode = mode;
    io.to(currentRoomCode).emit('gameModeUpdated', { gameMode: mode });
    console.log(`Game mode in room ${currentRoomCode} updated to ${mode}`);
  });

  // Update Tapatan layout (diagonals enable/disable) (Host only)
  socket.on('selectTapatanLayout', ({ diagonals }) => {
    const room = rooms.get(currentRoomCode);
    if (!room || room.hostId !== socket.id || room.status !== 'lobby') return;

    room.tapatanDiagonals = !!diagonals;
    io.to(currentRoomCode).emit('tapatanLayoutUpdated', { diagonals: room.tapatanDiagonals });
    console.log(`Tapatan diagonals in room ${currentRoomCode} set to ${room.tapatanDiagonals}`);
  });

  // Start the game (Host only)
  socket.on('startGame', () => {
    const room = rooms.get(currentRoomCode);
    if (!room || room.hostId !== socket.id || room.status !== 'lobby') return;

    if (room.players.length < 2) {
      socket.emit('errorMsg', 'Need at least 2 players to start the game.');
      return;
    }

    room.status = 'playing';
    
    // Reset player scores
    room.players.forEach(p => p.score = 0);

    if (room.gameMode === 'tapatan') {
      // Initialize Tapatan state
      room.tapatanBoard = Array(9).fill(null);
      room.tapatanPlaced = {};
      room.players.forEach(p => {
        room.tapatanPlaced[p.id] = 0;
      });
      room.turnIndex = 0;
    } else {
      room.lines = {};
      room.boxes = {};
      room.turnIndex = 0;
    }

    io.to(currentRoomCode).emit('gameStarted', room);
    console.log(`Game started in room ${currentRoomCode} in mode ${room.gameMode}`);
  });

  // Handle player line draw request
  socket.on('drawLine', ({ type, r, c }) => {
    const room = rooms.get(currentRoomCode);
    if (!room || room.status !== 'playing') return;

    // Verify it's this player's turn
    const activePlayer = room.players[room.turnIndex];
    if (!activePlayer || activePlayer.id !== socket.id) return;

    const lineKey = `${type}-${r}-${c}`;
    
    // Verify line doesn't already exist
    if (room.lines[lineKey]) return;

    // Draw the line
    room.lines[lineKey] = socket.id;

    // Check for completed boxes
    const N = room.gridSize;
    let boxesCompleted = 0;

    // Helper to check if a box is closed
    const checkBoxClosed = (row, col) => {
      const top = `h-${row}-${col}`;
      const bottom = `h-${row + 1}-${col}`;
      const left = `v-${row}-${col}`;
      const right = `v-${row}-${col + 1}`;
      
      return room.lines[top] && room.lines[bottom] && room.lines[left] && room.lines[right];
    };

    const captureBox = (row, col) => {
      const boxKey = `${row}-${col}`;
      if (!room.boxes[boxKey] && checkBoxClosed(row, col)) {
        room.boxes[boxKey] = {
          playerId: socket.id,
          color: activePlayer.color
        };
        activePlayer.score++;
        boxesCompleted++;
      }
    };

    if (type === 'h') {
      // Horizontal line can complete box below (r, c) or box above (r-1, c)
      if (r < N) captureBox(r, c);
      if (r > 0) captureBox(r - 1, c);
    } else if (type === 'v') {
      // Vertical line can complete box to right (r, c) or box to left (r, c-1)
      if (c < N) captureBox(r, c);
      if (c > 0) captureBox(r, c - 1);
    }

    // Check if game is over (total boxes = gridSize * gridSize)
    const totalBoxes = N * N;
    const capturedBoxesCount = Object.keys(room.boxes).length;

    if (capturedBoxesCount === totalBoxes) {
      room.status = 'finished';
      io.to(currentRoomCode).emit('gameFinished', room);
      console.log(`Game finished in room ${currentRoomCode}`);
    } else {
      // If no boxes were completed, pass turn to next player
      if (boxesCompleted === 0) {
        room.turnIndex = (room.turnIndex + 1) % room.players.length;
      }
      io.to(currentRoomCode).emit('gameStateUpdated', room);
    }
  });

  // Tapatan Place event
  socket.on('tapatanPlace', ({ index }) => {
    const room = rooms.get(currentRoomCode);
    if (!room || room.status !== 'playing' || room.gameMode !== 'tapatan') return;

    // Verify it's this player's turn
    const activePlayer = room.players[room.turnIndex];
    if (!activePlayer || activePlayer.id !== socket.id) return;

    // Ensure index is valid & empty
    if (index < 0 || index > 8 || room.tapatanBoard[index] !== null) return;

    // Ensure player has placed less than 3 coins
    const placedCount = room.tapatanPlaced[socket.id] || 0;
    if (placedCount >= 3) return;

    // Place the coin
    room.tapatanBoard[index] = socket.id;
    room.tapatanPlaced[socket.id] = placedCount + 1;

    // Check for win
    const winnerId = checkTapatanWin(room.tapatanBoard, room.tapatanDiagonals);
    if (winnerId) {
      handleTapatanWin(room, winnerId);
    } else {
      // Switch turn (Tapatan is 2-player)
      room.turnIndex = (room.turnIndex + 1) % 2;
      io.to(currentRoomCode).emit('gameStateUpdated', room);
    }
  });

  // Tapatan Move event
  socket.on('tapatanMove', ({ from, to }) => {
    const room = rooms.get(currentRoomCode);
    if (!room || room.status !== 'playing' || room.gameMode !== 'tapatan') return;

    // Verify it's this player's turn
    const activePlayer = room.players[room.turnIndex];
    if (!activePlayer || activePlayer.id !== socket.id) return;

    // Ensure all 6 coins are placed before moving is allowed
    const totalPlaced = Object.values(room.tapatanPlaced).reduce((a, b) => a + b, 0);
    if (totalPlaced < 6) return;

    // Ensure from & to are valid
    if (from < 0 || from > 8 || to < 0 || to > 8) return;

    // Ensure 'from' has active player's coin and 'to' is empty
    if (room.tapatanBoard[from] !== socket.id || room.tapatanBoard[to] !== null) return;

    // Ensure they are adjacent
    if (!areAdjacent(from, to, room.tapatanDiagonals)) return;

    // Execute move
    room.tapatanBoard[from] = null;
    room.tapatanBoard[to] = socket.id;

    // Check for win
    const winnerId = checkTapatanWin(room.tapatanBoard, room.tapatanDiagonals);
    if (winnerId) {
      handleTapatanWin(room, winnerId);
    } else {
      // Switch turn
      room.turnIndex = (room.turnIndex + 1) % 2;
      io.to(currentRoomCode).emit('gameStateUpdated', room);
    }
  });

  // Request rematch
  socket.on('requestRematch', () => {
    const room = rooms.get(currentRoomCode);
    if (!room || room.status !== 'finished') return;

    // Restart game with same players
    room.status = 'playing';
    room.players.forEach(p => p.score = 0);
    
    if (room.gameMode === 'tapatan') {
      room.tapatanBoard = Array(9).fill(null);
      room.tapatanPlaced = {};
      room.players.forEach(p => {
        room.tapatanPlaced[p.id] = 0;
      });
      room.turnIndex = Math.floor(Math.random() * Math.min(2, room.players.length)); // Randomize between active players
    } else {
      room.lines = {};
      room.boxes = {};
      room.turnIndex = Math.floor(Math.random() * room.players.length); // Randomize starting player
    }

    io.to(currentRoomCode).emit('gameStarted', room);
    console.log(`Rematch started in room ${currentRoomCode} in mode ${room.gameMode}`);
  });

  // Handle client disconnection
  socket.on('disconnect', () => {
    console.log(`Socket disconnected: ${socket.id}`);
    
    if (currentRoomCode) {
      const room = rooms.get(currentRoomCode);
      if (room) {
        // Remove player from the room
        const playerIndex = room.players.findIndex(p => p.id === socket.id);
        if (playerIndex !== -1) {
          const removedPlayer = room.players.splice(playerIndex, 1)[0];
          console.log(`Player ${removedPlayer.name} left room ${currentRoomCode}`);

          if (room.players.length === 0) {
            // Room is empty, delete it
            rooms.delete(currentRoomCode);
            console.log(`Room ${currentRoomCode} deleted as it is empty`);
          } else {
            // If the host left, assign a new host
            if (socket.id === room.hostId) {
              room.hostId = room.players[0].id;
              room.players[0].isHost = true;
              console.log(`Host left. New host is ${room.players[0].name}`);
            }

            // If game was playing and we have less than 2 players, go back to lobby
            if (room.status === 'playing' && room.players.length < 2) {
              room.status = 'lobby';
              io.to(currentRoomCode).emit('gameAborted', {
                message: 'Player disconnected. Not enough players to continue. Returning to lobby.',
                room
              });
            } else if (room.status === 'playing' && room.gameMode === 'tapatan' && (playerIndex === 0 || playerIndex === 1)) {
              // In Tapatan, if one of the first 2 players (active) leaves, abort the game
              room.status = 'lobby';
              room.tapatanBoard = null;
              room.tapatanPlaced = null;
              io.to(currentRoomCode).emit('gameAborted', {
                message: 'An active player disconnected. Returning to lobby.',
                room
              });
            } else {
              // Adjust turnIndex if it went out of bounds or to keep order
              if (room.status === 'playing') {
                room.turnIndex = room.turnIndex % (room.gameMode === 'tapatan' ? Math.min(2, room.players.length) : room.players.length);
              }
              io.to(currentRoomCode).emit('playerLeft', room);
            }
          }
        }
      }
    }
  });
});

// Start listening
server.listen(PORT, '0.0.0.0', () => {
  const IPs = getLocalIPs();
  console.log('\n==================================================');
  console.log('  🎨 CHUKKAL (Dots & Boxes) - LOCAL WIFI GAME  ');
  console.log('==================================================');
  console.log(` Server started on port: ${PORT}`);
  console.log('\n Players on the same WiFi network can join by opening:');
  IPs.forEach(ip => {
    console.log(`   👉 http://${ip}:${PORT}`);
  });
  console.log(`   👉 http://localhost:${PORT} (this device)`);
  console.log('==================================================\n');
});
