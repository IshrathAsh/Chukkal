// ==========================================
// CHUKKAL (Dots & Boxes) - Frontend client
// ==========================================

const socket = io();

// State variables
let myPlayerId = null;
let currentRoom = null;
let selectedColor = '#3b82f6';
let audioCtx = null;
let selectedTapatanNode = null;

// UI Screens
const screens = {
  landing: document.getElementById('landing-screen'),
  lobby: document.getElementById('lobby-screen'),
  game: document.getElementById('game-screen')
};

// Colors preset palette
const PRESET_COLORS = [
  '#3b82f6', // Slate Blue
  '#10b981', // Emerald Green
  '#f97316', // Coral Orange
  '#ec4899', // Pink / Rose Gold
  '#8b5cf6', // Neon Purple
  '#eab308'  // Gold / Yellow
];

// Initialize application on load
window.addEventListener('DOMContentLoaded', () => {
  setupBackgroundAnimation();
  setupColorPresets();
  setupEventHandlers();
  setupAudioUnlock(); // Setup gesture listeners to unlock audio context for iOS
  
  // Set random placeholder nickname
  const animals = ['Panda', 'Tiger', 'Fox', 'Koala', 'Cheetah', 'Leopard', 'Elephant', 'Otter'];
  const adjectives = ['Swift', 'Clever', 'Happy', 'Gentle', 'Bright', 'Golden', 'Spunky', 'Nimble'];
  const randomAnimal = animals[Math.floor(Math.random() * animals.length)];
  const randomAdjective = adjectives[Math.floor(Math.random() * adjectives.length)];
  document.getElementById('nickname-input').placeholder = `${randomAdjective} ${randomAnimal}`;
});

// --- SOUND EFFECTS (Web Audio API) ---
// Init Audio Context on first user click/interaction
function initAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
}

// Global unlock helper for iOS Safari Audio Autoplay restriction
function setupAudioUnlock() {
  const unlock = () => {
    initAudio();
    if (audioCtx) {
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().then(() => {
          console.log('AudioContext unlocked successfully via user gesture.');
          // Play silent note to prime iOS audio
          const buffer = audioCtx.createBuffer(1, 1, 22050);
          const source = audioCtx.createBufferSource();
          source.buffer = buffer;
          source.connect(audioCtx.destination);
          source.start(0);
        }).catch(err => console.warn('AudioContext unlock failed:', err));
      } else {
        // Already active, play a silent buffer just to ensure audio system is active
        try {
          const buffer = audioCtx.createBuffer(1, 1, 22050);
          const source = audioCtx.createBufferSource();
          source.buffer = buffer;
          source.connect(audioCtx.destination);
          source.start(0);
        } catch (e) {}
      }
      // Remove listeners so they only run once
      window.removeEventListener('click', unlock, true);
      window.removeEventListener('touchstart', unlock, true);
      window.removeEventListener('touchend', unlock, true);
    }
  };

  window.addEventListener('click', unlock, true);
  window.addEventListener('touchstart', unlock, true);
  window.addEventListener('touchend', unlock, true);
}

function playSound(type) {
  if (!audioCtx) return;
  
  try {
    // Resume context if suspended
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    
    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    
    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    const now = audioCtx.currentTime;
    
    if (type === 'click') {
      // Short click beep
      osc.type = 'sine';
      osc.frequency.setValueAtTime(400, now);
      osc.frequency.exponentialRampToValueAtTime(800, now + 0.08);
      gainNode.gain.setValueAtTime(0.1, now);
      gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.08);
      osc.start(now);
      osc.stop(now + 0.08);
    } else if (type === 'capture') {
      // High-pitched success chime
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, now); // C5
      osc.frequency.setValueAtTime(659.25, now + 0.08); // E5
      osc.frequency.setValueAtTime(783.99, now + 0.16); // G5
      gainNode.gain.setValueAtTime(0.15, now);
      gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
      osc.start(now);
      osc.stop(now + 0.3);
    } else if (type === 'win') {
      // Victory fanfare melody
      const notes = [261.63, 329.63, 392.00, 523.25]; // C4, E4, G4, C5
      const noteDuration = 0.12;
      notes.forEach((freq, index) => {
        const oscSub = audioCtx.createOscillator();
        const gainSub = audioCtx.createGain();
        oscSub.connect(gainSub);
        gainSub.connect(audioCtx.destination);
        
        oscSub.type = 'sine';
        oscSub.frequency.setValueAtTime(freq, now + index * noteDuration);
        gainSub.gain.setValueAtTime(0.12, now + index * noteDuration);
        gainSub.gain.exponentialRampToValueAtTime(0.01, now + (index + 1) * noteDuration);
        
        oscSub.start(now + index * noteDuration);
        oscSub.stop(now + (index + 1) * noteDuration);
      });
    } else if (type === 'abort') {
      // Sad error sound
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.linearRampToValueAtTime(110, now + 0.25);
      gainNode.gain.setValueAtTime(0.1, now);
      gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.25);
    }
  } catch (err) {
    console.warn('Audio play failed', err);
  }
}

// --- FLOATING BACKGROUND ANIMATION ---
function setupBackgroundAnimation() {
  const container = document.getElementById('bg-animation');
  if (!container) return;
  
  const dotCount = 35;
  for (let i = 0; i < dotCount; i++) {
    const dot = document.createElement('div');
    dot.className = 'bg-dot';
    
    // Randomize initial positions & animation speeds
    dot.style.left = `${Math.random() * 100}%`;
    dot.style.animationDelay = `${Math.random() * 25}s`;
    dot.style.animationDuration = `${15 + Math.random() * 20}s`;
    dot.style.transform = `scale(${0.5 + Math.random() * 1.5})`;
    
    container.appendChild(dot);
  }
}

// --- SETUP COLOR PICKER & PRESETS ---
function setupColorPresets() {
  const presetsContainer = document.getElementById('color-presets');
  const customPicker = document.getElementById('custom-color-picker');
  
  PRESET_COLORS.forEach((color, index) => {
    const dot = document.createElement('div');
    dot.className = 'color-dot';
    dot.style.backgroundColor = color;
    dot.style.color = color;
    
    if (index === 0) {
      dot.classList.add('selected');
      selectedColor = color;
      customPicker.value = color;
    }
    
    dot.addEventListener('click', () => {
      document.querySelectorAll('.color-dot').forEach(d => d.classList.remove('selected'));
      dot.classList.add('selected');
      selectedColor = color;
      customPicker.value = color;
      initAudio();
      playSound('click');
    });
    
    presetsContainer.appendChild(dot);
  });
  
  // Custom color picker integration
  customPicker.addEventListener('input', (e) => {
    selectedColor = e.target.value;
    document.querySelectorAll('.color-dot').forEach(d => d.classList.remove('selected'));
  });
}

// --- SCREEN NAVIGATION ---
function showScreen(screenId) {
  Object.values(screens).forEach(screen => screen.classList.remove('active'));
  screens[screenId].classList.add('active');
}

// --- TOAST NOTIFICATIONS ---
function showToast(message) {
  const toast = document.getElementById('error-toast');
  toast.innerText = message;
  toast.classList.add('show');
  
  setTimeout(() => {
    toast.classList.remove('show');
  }, 4000);
}

// --- LOBBY LINK COPY ---
function setupEventHandlers() {
  const copyBtn = document.getElementById('copy-link-btn');

  const showCopySuccess = () => {
    playSound('click');
    const originalSvg = copyBtn.innerHTML;
    copyBtn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>`;
    setTimeout(() => {
      copyBtn.innerHTML = originalSvg;
    }, 1500);
  };

  const fallbackCopyText = (text) => {
    try {
      const textArea = document.createElement("textarea");
      textArea.value = text;
      textArea.style.top = "0";
      textArea.style.left = "0";
      textArea.style.position = "fixed";
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      const successful = document.execCommand('copy');
      document.body.removeChild(textArea);
      if (successful) {
        showCopySuccess();
      } else {
        showToast('Please manually copy the URL.');
      }
    } catch (err) {
      showToast('Please manually copy the URL.');
    }
  };

  copyBtn.addEventListener('click', () => {
    initAudio();
    const selectEl = document.getElementById('wifi-ip-select');
    const textEl = document.getElementById('wifi-link-text');
    const linkText = (selectEl.style.display !== 'none') ? selectEl.value : textEl.innerText;
    
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(linkText)
        .then(showCopySuccess)
        .catch(() => fallbackCopyText(linkText));
    } else {
      fallbackCopyText(linkText);
    }
  });

  // Host game from app drawer
  const handleHostGame = (mode) => {
    initAudio();
    playSound('click');
    const name = document.getElementById('nickname-input').value.trim() || document.getElementById('nickname-input').placeholder;
    socket.emit('createRoom', { name, color: selectedColor, mode });
  };

  document.getElementById('app-card-dots').addEventListener('click', () => handleHostGame('dots'));
  document.getElementById('app-card-tapatan').addEventListener('click', () => handleHostGame('tapatan'));

  document.getElementById('launch-dots-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    handleHostGame('dots');
  });
  document.getElementById('launch-tapatan-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    handleHostGame('tapatan');
  });

  // Tapatan Layout Selection (Host Only)
  document.getElementById('layout-std-btn').addEventListener('click', () => {
    initAudio();
    playSound('click');
    socket.emit('selectTapatanLayout', { diagonals: true });
  });

  document.getElementById('layout-hard-btn').addEventListener('click', () => {
    initAudio();
    playSound('click');
    socket.emit('selectTapatanLayout', { diagonals: false });
  });

  // Join Room
  document.getElementById('join-room-btn').addEventListener('click', () => {
    initAudio();
    playSound('click');
    const name = document.getElementById('nickname-input').value.trim() || document.getElementById('nickname-input').placeholder;
    const roomCode = document.getElementById('room-code-input').value.trim();
    
    if (!roomCode) {
      showToast('Please enter a room code.');
      return;
    }
    socket.emit('joinRoom', { roomCode, name, color: selectedColor });
  });

  // Grid Size Slider (Host Only)
  const range = document.getElementById('grid-size-range');
  const rangeVal = document.getElementById('grid-size-val');
  range.addEventListener('input', (e) => {
    const size = e.target.value;
    rangeVal.innerText = `${size}x${size}`;
    socket.emit('updateGridSize', { size: parseInt(size) });
  });

  // Start Game Button (Host Only)
  document.getElementById('start-game-btn').addEventListener('click', () => {
    initAudio();
    playSound('click');
    socket.emit('startGame');
  });

  // Game Mode Selection (Host Only)
  document.getElementById('mode-dots-btn').addEventListener('click', () => {
    initAudio();
    playSound('click');
    socket.emit('selectGameMode', { mode: 'dots' });
  });

  document.getElementById('mode-tapatan-btn').addEventListener('click', () => {
    initAudio();
    playSound('click');
    socket.emit('selectGameMode', { mode: 'tapatan' });
  });

  // Leave Room buttons
  const leaveLobby = () => {
    initAudio();
    playSound('click');
    window.location.reload(); // Hard reset is safest for networking disconnects
  };
  document.getElementById('leave-lobby-btn').addEventListener('click', leaveLobby);
  document.getElementById('leave-game-btn').addEventListener('click', leaveLobby);
  document.getElementById('exit-lobby-btn').addEventListener('click', leaveLobby);

  // Rematch request
  document.getElementById('rematch-btn').addEventListener('click', () => {
    initAudio();
    playSound('click');
    document.getElementById('game-over-overlay').classList.remove('active');
    socket.emit('requestRematch');
  });
}

// --- SOCKET EVENTS ---
socket.on('connect', () => {
  myPlayerId = socket.id;
  console.log(`Connected to websocket. ID: ${myPlayerId}`);
});

socket.on('errorMsg', (msg) => {
  playSound('abort');
  showToast(msg);
});

socket.on('roomCreated', (room) => {
  currentRoom = room;
  updateLobbyView(room);
  showScreen('lobby');
});

socket.on('playerJoined', (room) => {
  currentRoom = room;
  playSound('click');
  updateLobbyView(room);
  showScreen('lobby');
});

socket.on('playerLeft', (room) => {
  currentRoom = room;
  playSound('abort');
  updateLobbyView(room);
});

socket.on('gridSizeUpdated', ({ gridSize }) => {
  document.getElementById('grid-size-range').value = gridSize;
  document.getElementById('grid-size-val').innerText = `${gridSize}x${gridSize}`;
});

socket.on('gameModeUpdated', ({ gameMode }) => {
  updateGameModeUI(gameMode);
});

socket.on('tapatanLayoutUpdated', ({ diagonals }) => {
  if (currentRoom) {
    currentRoom.tapatanDiagonals = diagonals;
  }
  updateTapatanLayoutUI(diagonals);
});

socket.on('gameStarted', (room) => {
  currentRoom = room;
  playSound('win'); // cheerful starting sound
  setupGameBoard(room);
  updateGameView(room);
  showScreen('game');
});

socket.on('gameStateUpdated', (room) => {
  currentRoom = room;
  updateGameView(room);
});

socket.on('gameFinished', (room) => {
  currentRoom = room;
  updateGameView(room);
  playSound('win');
  showGameOverOverlay(room);
});

socket.on('gameAborted', ({ message, room }) => {
  currentRoom = room;
  playSound('abort');
  showToast(message);
  updateLobbyView(room);
  showScreen('lobby');
});

// --- RENDER LOBBY SCREEN ---
function updateLobbyView(room) {
  updateGameModeUI(room.gameMode);
  
  // Update Tapatan layout settings
  const layoutDisplay = document.getElementById('lobby-tapatan-layout-display');
  if (room.gameMode === 'tapatan') {
    layoutDisplay.style.display = 'block';
    updateTapatanLayoutUI(room.tapatanDiagonals);
  } else {
    layoutDisplay.style.display = 'none';
  }
  
  document.getElementById('room-code-text').innerText = room.code;
  document.getElementById('player-count').innerText = room.players.length;
  
  // Update connection links
  const port = window.location.port ? `:${window.location.port}` : '';
  const protocol = window.location.protocol;
  const currentHostname = window.location.hostname;
  const isLoopback = (currentHostname === 'localhost' || currentHostname === '127.0.0.1' || currentHostname === '::1');
  
  const ipSelect = document.getElementById('wifi-ip-select');
  const ipText = document.getElementById('wifi-link-text');
  
  ipSelect.innerHTML = '';
  
  if (isLoopback && room.serverIPs && room.serverIPs.length > 0) {
    if (room.serverIPs.length === 1) {
      ipSelect.style.display = 'none';
      ipText.style.display = 'inline';
      ipText.innerText = `${protocol}//${room.serverIPs[0]}${port}`;
    } else {
      ipText.style.display = 'none';
      ipSelect.style.display = 'inline-block';
      room.serverIPs.forEach(ip => {
        const option = document.createElement('option');
        option.value = `${protocol}//${ip}${port}`;
        option.innerText = `${protocol}//${ip}${port}`;
        ipSelect.appendChild(option);
      });
    }
  } else {
    ipSelect.style.display = 'none';
    ipText.style.display = 'inline';
    ipText.innerText = `${protocol}//${currentHostname}${port}`;
  }

  const listContainer = document.getElementById('lobby-players-list');
  listContainer.innerHTML = '';

  room.players.forEach(p => {
    const item = document.createElement('div');
    item.className = 'player-item';
    
    const dot = document.createElement('div');
    dot.className = 'player-avatar-circle';
    dot.style.color = p.color;
    dot.style.backgroundColor = p.color;
    
    const name = document.createElement('span');
    name.className = 'player-item-name';
    name.innerText = p.name;
    
    item.appendChild(dot);
    item.appendChild(name);
    
    // Add Host badge
    if (p.isHost) {
      const badge = document.createElement('span');
      badge.className = 'player-badge badge-host';
      badge.innerText = 'Host';
      item.appendChild(badge);
    }
    
    // Add You badge
    if (p.id === myPlayerId) {
      const badge = document.createElement('span');
      badge.className = 'player-badge badge-you';
      badge.innerText = 'You';
      item.appendChild(badge);
    }
    
    listContainer.appendChild(item);
  });

  // Host Controls Visibility
  const isHost = room.hostId === myPlayerId;
  const hostCtrls = document.getElementById('host-controls');
  const waitMsg = document.getElementById('client-waiting');
  
  if (isHost) {
    hostCtrls.style.display = 'block';
    waitMsg.style.display = 'none';
  } else {
    hostCtrls.style.display = 'none';
    waitMsg.style.display = 'flex';
  }
}

// --- RENDER GAME BOARD STRUCTURE ---
// Game Mode UI sync helper
function updateGameModeUI(mode) {
  const dotsBtn = document.getElementById('mode-dots-btn');
  const tapatanBtn = document.getElementById('mode-tapatan-btn');
  const sizeGroup = document.getElementById('grid-size-control-group');
  const modeText = document.getElementById('selected-mode-text');
  const tapatanOpts = document.getElementById('tapatan-options-container');

  if (!dotsBtn || !tapatanBtn || !sizeGroup || !modeText) return;

  if (mode === 'tapatan') {
    dotsBtn.classList.remove('active');
    tapatanBtn.classList.add('active');
    sizeGroup.style.display = 'none';
    if (tapatanOpts) tapatanOpts.style.display = 'block';
    modeText.innerText = 'Tapatan (3 Coins)';
    modeText.style.color = '#60a5fa';
  } else {
    tapatanBtn.classList.remove('active');
    dotsBtn.classList.add('active');
    sizeGroup.style.display = 'block';
    if (tapatanOpts) tapatanOpts.style.display = 'none';
    modeText.innerText = 'Dots & Boxes';
    modeText.style.color = '#60a5fa';
  }
}

function updateTapatanLayoutUI(diagonals) {
  const stdBtn = document.getElementById('layout-std-btn');
  const hardBtn = document.getElementById('layout-hard-btn');
  const layoutText = document.getElementById('selected-layout-text');

  if (!stdBtn || !hardBtn || !layoutText) return;

  if (diagonals) {
    stdBtn.classList.add('active');
    hardBtn.classList.remove('active');
    layoutText.innerText = 'Standard (Diagonals)';
    layoutText.style.color = '#fbbf24';
  } else {
    stdBtn.classList.remove('active');
    hardBtn.classList.add('active');
    layoutText.innerText = 'Hard (No Diagonals)';
    layoutText.style.color = '#ef4444';
  }
}

// Tapatan Node Click Handler
function onTapatanNodeClicked(index) {
  // Guard check: is it my turn?
  const activePlayer = currentRoom.players[currentRoom.turnIndex];
  if (!activePlayer || activePlayer.id !== myPlayerId) return;

  const placedCount = currentRoom.tapatanPlaced[myPlayerId] || 0;
  
  if (placedCount < 3) {
    // --- Phase 1: Placement ---
    if (currentRoom.tapatanBoard[index] !== null) return; // not empty

    initAudio();
    playSound('click');
    socket.emit('tapatanPlace', { index });
  } else {
    // --- Phase 2: Movement ---
    const totalPlaced = Object.values(currentRoom.tapatanPlaced).reduce((a, b) => a + b, 0);
    if (totalPlaced < 6) return; // Wait for both to place all 3 coins

    const owner = currentRoom.tapatanBoard[index];

    if (owner === myPlayerId) {
      // Select my piece
      initAudio();
      playSound('click');
      selectedTapatanNode = index;
      updateGameView(currentRoom); // refresh view to show highlights
    } else if (selectedTapatanNode !== null && owner === null) {
      // Try to move to empty node
      const TAPATAN_ADJACENCY = currentRoom.tapatanDiagonals ? {
        0: [1, 3, 4],
        1: [0, 2, 4],
        2: [1, 5, 4],
        3: [0, 6, 4],
        4: [0, 1, 2, 3, 5, 6, 7, 8],
        5: [2, 8, 4],
        6: [3, 7, 4],
        7: [6, 8, 4],
        8: [5, 7, 4]
      } : {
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
      
      const adjacent = TAPATAN_ADJACENCY[selectedTapatanNode] || [];
      if (adjacent.includes(index)) {
        initAudio();
        playSound('click');
        socket.emit('tapatanMove', { from: selectedTapatanNode, to: index });
        selectedTapatanNode = null;
      }
    }
  }
}

// --- RENDER GAME BOARD STRUCTURE ---
function setupGameBoard(room) {
  const board = document.getElementById('board');
  board.innerHTML = '';

  if (room.gameMode === 'tapatan') {
    // Render Tapatan Board
    // 1. Render the background connections SVG
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "tapatan-svg-lines");
    svg.innerHTML = `
      <!-- Outer Border -->
      <line x1="15%" y1="15%" x2="85%" y2="15%" stroke="var(--line-empty)" stroke-width="4" />
      <line x1="85%" y1="15%" x2="85%" y2="85%" stroke="var(--line-empty)" stroke-width="4" />
      <line x1="85%" y1="85%" x2="15%" y2="85%" stroke="var(--line-empty)" stroke-width="4" />
      <line x1="15%" y1="85%" x2="15%" y2="15%" stroke="var(--line-empty)" stroke-width="4" />
      <!-- Horizontal and Vertical crosses -->
      <line x1="15%" y1="50%" x2="85%" y2="50%" stroke="var(--line-empty)" stroke-width="4" />
      <line x1="50%" y1="15%" x2="50%" y2="85%" stroke="var(--line-empty)" stroke-width="4" />
      <!-- Diagonals -->
      ${room.tapatanDiagonals ? `
      <line x1="15%" y1="15%" x2="85%" y2="85%" stroke="var(--line-empty)" stroke-width="4" />
      <line x1="85%" y1="15%" x2="15%" y2="85%" stroke="var(--line-empty)" stroke-width="4" />
      ` : ''}
    `;
    board.appendChild(svg);

    // 2. Render 9 interactive nodes
    const nodeCoords = [
      { top: "15%", left: "15%" }, // 0
      { top: "15%", left: "50%" }, // 1
      { top: "15%", left: "85%" }, // 2
      { top: "50%", left: "15%" }, // 3
      { top: "50%", left: "50%" }, // 4
      { top: "50%", left: "85%" }, // 5
      { top: "85%", left: "15%" }, // 6
      { top: "85%", left: "50%" }, // 7
      { top: "85%", left: "85%" }  // 8
    ];

    nodeCoords.forEach((coord, index) => {
      const node = document.createElement('button');
      node.className = 'tapatan-node';
      node.id = `tapatan-node-${index}`;
      node.style.top = coord.top;
      node.style.left = coord.left;

      node.addEventListener('click', () => onTapatanNodeClicked(index));
      board.appendChild(node);
    });

    selectedTapatanNode = null; // reset selection
  } else {
    const N = room.gridSize;
    // S% is the percentage width/height for one cell
    const S = 100 / N;
    
    // 1. Create Boxes first (bottom layer)
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const box = document.createElement('div');
        box.className = 'box';
        box.id = `box-${r}-${c}`;
        box.style.width = `calc(${S}% - 6px)`;
        box.style.height = `calc(${S}% - 6px)`;
        box.style.top = `${(r + 0.5) * S}%`;
        box.style.left = `${(c + 0.5) * S}%`;
        
        board.appendChild(box);
      }
    }
    
    // 2. Create Lines (middle layer)
    for (let r = 0; r <= N; r++) {
      for (let c = 0; c < N; c++) {
        const line = document.createElement('button');
        line.className = 'line horizontal';
        line.setAttribute('data-type', 'h');
        line.setAttribute('data-r', r);
        line.setAttribute('data-c', c);
        
        line.style.width = `${S}%`;
        line.style.top = `${r * S}%`;
        line.style.left = `${(c + 0.5) * S}%`;
        
        const inner = document.createElement('div');
        inner.className = 'line-inner';
        line.appendChild(inner);
        
        line.addEventListener('click', () => onLineClicked('h', r, c));
        
        board.appendChild(line);
      }
    }

    for (let r = 0; r < N; r++) {
      for (let c = 0; c <= N; c++) {
        const line = document.createElement('button');
        line.className = 'line vertical';
        line.setAttribute('data-type', 'v');
        line.setAttribute('data-r', r);
        line.setAttribute('data-c', c);
        
        line.style.height = `${S}%`;
        line.style.top = `${(r + 0.5) * S}%`;
        line.style.left = `${c * S}%`;
        
        const inner = document.createElement('div');
        inner.className = 'line-inner';
        line.appendChild(inner);
        
        line.addEventListener('click', () => onLineClicked('v', r, c));
        
        board.appendChild(line);
      }
    }

    // 3. Create Dots (top layer)
    for (let r = 0; r <= N; r++) {
      for (let c = 0; c <= N; c++) {
        const dot = document.createElement('div');
        dot.className = 'dot';
        dot.id = `dot-${r}-${c}`;
        dot.style.top = `${r * S}%`;
        dot.style.left = `${c * S}%`;
        
        board.appendChild(dot);
      }
    }
  }
}

// Line click handler
function onLineClicked(type, r, c) {
  // Guard check: is it my turn?
  const activePlayer = currentRoom.players[currentRoom.turnIndex];
  if (!activePlayer || activePlayer.id !== myPlayerId) return;

  const lineKey = `${type}-${r}-${c}`;
  if (currentRoom.lines[lineKey]) return; // already drawn

  playSound('click');
  socket.emit('drawLine', { type, r, c });
}

// --- UPDATE GAME STATE VIEW ---
// --- UPDATE GAME STATE VIEW ---
function updateGameView(room) {
  document.getElementById('game-room-code').innerText = room.code;

  const isSpectator = !room.players.slice(0, 2).some(p => p.id === myPlayerId);
  const activePlayer = room.players[room.turnIndex];
  const myTurn = activePlayer && activePlayer.id === myPlayerId;

  if (room.gameMode === 'tapatan') {
    document.getElementById('game-grid-size-tag').innerText = "Tapatan (3 Coins)";
    
    if (!myTurn || (selectedTapatanNode !== null && room.tapatanBoard[selectedTapatanNode] !== myPlayerId)) {
      selectedTapatanNode = null;
    }

    // Update Turn Banner Text
    const banner = document.getElementById('turn-banner');
    const bannerText = document.getElementById('turn-banner-text');
    if (room.status === 'playing') {
      if (isSpectator) {
        bannerText.innerText = `Spectating: Waiting for ${activePlayer.name}'s turn...`;
        banner.style.color = 'var(--text-secondary)';
        banner.style.boxShadow = 'none';
      } else if (myTurn) {
        const placedCount = room.tapatanPlaced[myPlayerId] || 0;
        if (placedCount < 3) {
          bannerText.innerText = `YOUR TURN! Place a coin on any dot.`;
        } else {
          bannerText.innerText = selectedTapatanNode === null ? `YOUR TURN! Select one of your coins.` : `YOUR TURN! Choose an adjacent empty dot to move.`;
        }
        banner.style.color = activePlayer.color;
        banner.style.boxShadow = `inset 0 -1px 10px ${activePlayer.color}33`;
      } else {
        bannerText.innerText = `Waiting for ${activePlayer.name}'s turn...`;
        banner.style.color = 'var(--text-secondary)';
        banner.style.boxShadow = 'none';
      }
    }

    // Render Scores Cards
    const scoreContainer = document.getElementById('game-scoreboard');
    scoreContainer.innerHTML = '';

    room.players.forEach((p, idx) => {
      const card = document.createElement('div');
      card.className = 'scoreboard-card';
      card.style.color = p.color;
      
      const isPlayerActive = idx < 2;
      
      if (room.status === 'playing' && isPlayerActive && activePlayer.id === p.id) {
        card.classList.add('active-turn');
        card.style.setProperty('--primary-glow', `${p.color}33`);
      }

      const details = document.createElement('div');
      details.className = 'scoreboard-details';

      const name = document.createElement('span');
      name.className = 'scoreboard-name';
      name.innerText = p.name;
      if (p.id === myPlayerId) name.innerText += ' (You)';

      const status = document.createElement('span');
      status.className = 'scoreboard-status';
      if (isPlayerActive) {
        status.innerText = p.isHost ? 'Host / Player' : 'Player';
      } else {
        status.innerText = 'Spectator';
      }

      details.appendChild(name);
      details.appendChild(status);

      const score = document.createElement('span');
      score.className = 'scoreboard-score';
      score.innerText = isPlayerActive ? p.score : '-';

      card.appendChild(details);
      card.appendChild(score);
      scoreContainer.appendChild(card);
    });

    // Render Coins State on Board
    const TAPATAN_ADJACENCY = room.tapatanDiagonals ? {
      0: [1, 3, 4],
      1: [0, 2, 4],
      2: [1, 5, 4],
      3: [0, 6, 4],
      4: [0, 1, 2, 3, 5, 6, 7, 8],
      5: [2, 8, 4],
      6: [3, 7, 4],
      7: [6, 8, 4],
      8: [5, 7, 4]
    } : {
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

    const validMoves = (selectedTapatanNode !== null) 
      ? (TAPATAN_ADJACENCY[selectedTapatanNode] || []).filter(idx => room.tapatanBoard[idx] === null) 
      : [];

    for (let i = 0; i < 9; i++) {
      const nodeEl = document.getElementById(`tapatan-node-${i}`);
      if (!nodeEl) continue;

      nodeEl.className = 'tapatan-node';
      nodeEl.innerHTML = '';

      const occupantId = room.tapatanBoard[i];
      if (occupantId !== null) {
        nodeEl.classList.add('has-coin');
        const occupant = room.players.find(p => p.id === occupantId);
        
        if (occupant) {
          const coin = document.createElement('div');
          coin.className = 'tapatan-coin';
          coin.style.backgroundColor = occupant.color;
          coin.style.color = '#ffffff';
          coin.style.borderColor = occupant.color;
          coin.innerText = occupant.name.charAt(0).toUpperCase();

          if (selectedTapatanNode === i) {
            coin.classList.add('selected');
            // Set outline color for glowing shadow via css variable fallback
            coin.style.color = occupant.color;
          }

          nodeEl.appendChild(coin);
        }
      } else {
        if (validMoves.includes(i)) {
          nodeEl.classList.add('valid-move');
        }
      }
    }
    return;
  }

  // Dots & Boxes Logic
  document.getElementById('game-grid-size-tag').innerText = `${room.gridSize}x${room.gridSize} Grid`;

  // Update hover color variable on game board based on active player's color
  // So client knows what color line they are drawing
  const boardEl = document.getElementById('board');
  if (myTurn) {
    const myDetails = room.players.find(p => p.id === myPlayerId);
    boardEl.style.setProperty('--hover-color', myDetails ? myDetails.color : 'rgba(255,255,255,0.4)');
  } else {
    boardEl.style.setProperty('--hover-color', 'transparent'); // No preview hover if not your turn
  }

  // Update Turn Banner Text
  const banner = document.getElementById('turn-banner');
  const bannerText = document.getElementById('turn-banner-text');
  if (room.status === 'playing') {
    if (myTurn) {
      bannerText.innerText = `YOUR TURN! Draw a line.`;
      banner.style.color = activePlayer.color;
      banner.style.boxShadow = `inset 0 -1px 10px ${activePlayer.color}33`;
    } else {
      bannerText.innerText = `Waiting for ${activePlayer.name}'s turn...`;
      banner.style.color = 'var(--text-secondary)';
      banner.style.boxShadow = 'none';
    }
  }

  // Render Scores Cards
  const scoreContainer = document.getElementById('game-scoreboard');
  scoreContainer.innerHTML = '';

  room.players.forEach(p => {
    const card = document.createElement('div');
    card.className = 'scoreboard-card';
    card.style.color = p.color;
    
    if (room.players[room.turnIndex].id === p.id && room.status === 'playing') {
      card.classList.add('active-turn');
      card.style.setProperty('--primary-glow', `${p.color}33`);
    }

    const details = document.createElement('div');
    details.className = 'scoreboard-details';

    const name = document.createElement('span');
    name.className = 'scoreboard-name';
    name.innerText = p.name;
    if (p.id === myPlayerId) name.innerText += ' (You)';

    const status = document.createElement('span');
    status.className = 'scoreboard-status';
    status.innerText = p.isHost ? 'Host' : 'Player';

    details.appendChild(name);
    details.appendChild(status);

    const score = document.createElement('span');
    score.className = 'scoreboard-score';
    score.innerText = p.score;

    card.appendChild(details);
    card.appendChild(score);
    scoreContainer.appendChild(card);
  });

  // Render Lines & Boxes drawn state
  // Check lines
  Object.keys(room.lines).forEach(lineKey => {
    const [type, r, c] = lineKey.split('-');
    const playerId = room.lines[lineKey];
    const player = room.players.find(p => p.id === playerId);
    if (!player) return;

    const lineEl = document.querySelector(`.line[data-type="${type}"][data-r="${r}"][data-c="${c}"]`);
    if (lineEl && !lineEl.classList.contains('drawn')) {
      lineEl.classList.add('drawn');
      lineEl.style.setProperty('--line-color', player.color);
      
      // Highlight end dots
      highlightDots(type, parseInt(r), parseInt(c));
    }
  });

  // Check captured boxes
  let capturedAudioTrigger = false;
  Object.keys(room.boxes).forEach(boxKey => {
    const [r, c] = boxKey.split('-');
    const boxInfo = room.boxes[boxKey];
    
    const boxEl = document.getElementById(`box-${r}-${c}`);
    if (boxEl && !boxEl.classList.contains('captured')) {
      boxEl.classList.add('captured');
      boxEl.style.backgroundColor = boxInfo.color + '26'; // 15% opacity player color for fill
      boxEl.style.border = `2px solid ${boxInfo.color}88`; // matching border outline
      
      // Get capturing player nickname initial
      const capturer = room.players.find(p => p.id === boxInfo.playerId);
      const initial = capturer ? capturer.name.charAt(0).toUpperCase() : '•';
      boxEl.setAttribute('data-initial', initial);
      
      capturedAudioTrigger = true;
    }
  });

  if (capturedAudioTrigger) {
    playSound('capture');
  }
}

// Function to make end dots of drawn lines highlighted
function highlightDots(type, r, c) {
  const d1 = document.getElementById(`dot-${r}-${c}`);
  if (type === 'h') {
    const d2 = document.getElementById(`dot-${r}-${c+1}`);
    if (d1) d1.classList.add('highlighted');
    if (d2) d2.classList.add('highlighted');
  } else if (type === 'v') {
    const d2 = document.getElementById(`dot-${r+1}-${c}`);
    if (d1) d1.classList.add('highlighted');
    if (d2) d2.classList.add('highlighted');
  }
}

// --- OVERLAY: GAME OVER SCREEN ---
function showGameOverOverlay(room) {
  const overlay = document.getElementById('game-over-overlay');
  
  // Find winner(s)
  let maxScore = -1;
  let winners = [];
  
  room.players.forEach(p => {
    if (p.score > maxScore) {
      maxScore = p.score;
      winners = [p];
    } else if (p.score === maxScore) {
      winners.push(p);
    }
  });

  const announcement = document.getElementById('winner-announcement');
  announcement.innerHTML = '';

  const crown = document.createElement('div');
  crown.className = 'winner-crown';
  crown.innerText = '👑';
  announcement.appendChild(crown);

  const nameTag = document.createElement('div');
  nameTag.className = 'winner-name-text';

  if (winners.length === 1) {
    const winner = winners[0];
    nameTag.innerText = `${winner.name} Wins!`;
    nameTag.style.backgroundColor = winner.color;
    nameTag.style.boxShadow = `0 4px 15px ${winner.color}66`;
    
    // Confetti!
    triggerConfetti(winner.color);
  } else {
    nameTag.innerText = "It's a Tie!";
    nameTag.style.backgroundColor = '#4b5563'; // neutral grey
    nameTag.style.boxShadow = `0 4px 15px rgba(0,0,0,0.5)`;
    
    // Confetti with multi colors
    triggerConfetti('#3b82f6', '#10b981');
  }
  announcement.appendChild(nameTag);

  // Render overlay scoreboard list
  const overlayScoreList = document.getElementById('overlay-scoreboard');
  overlayScoreList.innerHTML = '';

  // Sort players by score descending
  const sortedPlayers = [...room.players].sort((a,b) => b.score - a.score);

  sortedPlayers.forEach(p => {
    const row = document.createElement('div');
    row.className = 'overlay-score-item';
    row.style.borderLeft = `4px solid ${p.color}`;
    
    const isWinner = winners.some(w => w.id === p.id);
    if (isWinner) {
      row.classList.add('winner-row');
    }

    const name = document.createElement('span');
    name.innerText = p.name + (p.id === myPlayerId ? ' (You)' : '');
    name.style.fontWeight = isWinner ? '600' : '400';

    const score = document.createElement('span');
    score.innerText = `${p.score} pts`;
    score.style.fontWeight = 'bold';
    
    row.appendChild(name);
    row.appendChild(score);
    overlayScoreList.appendChild(row);
  });

  // Enable/disable rematch button (Host only can request rematch)
  const isHost = room.hostId === myPlayerId;
  const rematchBtn = document.getElementById('rematch-btn');
  if (isHost) {
    rematchBtn.style.display = 'block';
    rematchBtn.innerText = 'Rematch';
  } else {
    rematchBtn.style.display = 'none';
  }

  overlay.classList.add('active');
}

// --- OFFLINE CONFETTI ENGINE (Canvas-based) ---
let confettiAnimationId = null;
function triggerConfetti(...colors) {
  const canvas = document.getElementById('confetti-canvas');
  const ctx = canvas.getContext('2d');
  
  // Resize canvas
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  
  window.addEventListener('resize', () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  });

  const particleCount = 130;
  const particles = [];
  const colorPalette = colors.length > 0 ? colors : PRESET_COLORS;

  class ConfettiParticle {
    constructor() {
      this.x = canvas.width / 2;
      this.y = canvas.height + 20; // Start at the bottom
      this.size = 5 + Math.random() * 8;
      
      // Explosion vector (arc upwards)
      const angle = Math.PI * 1.2 + Math.random() * Math.PI * 0.6; // upward arc
      const speed = 10 + Math.random() * 16;
      this.vx = Math.cos(angle) * speed;
      this.vy = Math.sin(angle) * speed;
      
      this.color = colorPalette[Math.floor(Math.random() * colorPalette.length)];
      this.rotation = Math.random() * 360;
      this.rotationSpeed = -5 + Math.random() * 10;
      this.gravity = 0.35;
      this.drag = 0.97;
    }

    update() {
      this.vy += this.gravity;
      this.vx *= this.drag;
      this.vy *= this.drag;
      
      this.x += this.vx;
      this.y += this.vy;
      this.rotation += this.rotationSpeed;
    }

    draw() {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate((this.rotation * Math.PI) / 180);
      ctx.fillStyle = this.color;
      
      // Draw a small rectangle/square
      ctx.fillRect(-this.size / 2, -this.size / 2, this.size, this.size);
      ctx.restore();
    }
  }

  // Populate particles
  for (let i = 0; i < particleCount; i++) {
    particles.push(new ConfettiParticle());
  }

  if (confettiAnimationId) {
    cancelAnimationFrame(confettiAnimationId);
  }

  function animate() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    let active = false;
    particles.forEach(p => {
      p.update();
      p.draw();
      
      // Keep running if particles are still on screen
      if (p.y < canvas.height + 50 && p.x > -50 && p.x < canvas.width + 50) {
        active = true;
      }
    });

    if (active) {
      confettiAnimationId = requestAnimationFrame(animate);
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  animate();
}
