import { characters } from './characters.js';

// Setup Socket
const socket = io("https://willis-transported-placidly.ngrok-free.dev", {
    transports: ['websocket', 'polling'],
    extraHeaders: {
        "ngrok-skip-browser-warning": "true"
    }
});

// Debug
socket.on('connect', () => console.log("Socket connected:", socket.id));
socket.on('connect_error', (err) => console.error("Connection error:", err));

// State
let roomCode = '';
let myUsername = '';
let myCharId = null;

// Elements
const screens = {
    setup: document.getElementById('screen-setup'),
    lobby: document.getElementById('screen-lobby'),
    game: document.getElementById('screen-game'),
    result: document.getElementById('screen-result')
};

// --- NAVIGATION ---
const showScreen = (name) => {
    Object.values(screens).forEach(s => s.classList.add('hidden'));
    screens[name].classList.remove('hidden');
};

// --- HOME/SETUP ---
// Skip Home, show Setup directly
showScreen('setup');

const inputName = document.getElementById('input-name');
const roomInputs = document.querySelectorAll('.code-char');
const setupError = document.getElementById('setup-error');

// Input Logic
roomInputs.forEach((input, idx) => {
    input.addEventListener('input', (e) => {
        const val = e.target.value.toUpperCase();
        e.target.value = val; // Force uppercase
        
        if (val.length === 1 && idx < roomInputs.length - 1) {
            roomInputs[idx + 1].focus();
        }
    });
    
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace' && e.target.value === '' && idx > 0) {
            roomInputs[idx - 1].focus();
        }
    });
    
    // Paste support
    input.addEventListener('paste', (e) => {
        e.preventDefault();
        const text = (e.clipboardData || window.clipboardData).getData('text').toUpperCase();
        if(!text) return;
        
        let chars = text.split('');
        let currentIdx = idx;
        
        chars.forEach(char => {
            if (currentIdx < roomInputs.length && /[A-Z0-9]/.test(char)) {
                roomInputs[currentIdx].value = char;
                currentIdx++;
            }
        });
        
        if (currentIdx < roomInputs.length) {
            roomInputs[currentIdx].focus();
        } else {
            roomInputs[roomInputs.length - 1].focus();
        }
    });
});

document.getElementById('btn-setup-go').onclick = () => {
    const name = inputName.value.trim().toUpperCase();
    // Collect code
    let code = '';
    roomInputs.forEach(input => code += input.value);
    code = code.trim().toUpperCase();
    
    if (name.length < 1) {
        setupError.innerText = "ENTER YOUR NAME";
        return;
    }
    if (code.length !== 4) {
        setupError.innerText = "CODE MUST BE 4 LETTERS";
        return;
    }
    
    setupError.innerText = "";
    myUsername = name;
    roomCode = code;
    
    socket.emit('join_lobby', { roomCode: code, username: name });
};

// --- LOBBY ---
const lobbyCode = document.getElementById('lobby-code');
const btnCopy = document.getElementById('btn-copy-code');
const lobbyMsg = document.getElementById('lobby-msg');
const selectionGrid = document.getElementById('selection-grid');
const selectionArea = document.getElementById('selection-area');

// Copy Code
btnCopy.onclick = () => {
    navigator.clipboard.writeText(roomCode);
    btnCopy.innerText = "✅";
    setTimeout(() => btnCopy.innerText = "📋", 1500);
};

// Socket: Joined
socket.on('joined_lobby', (code) => {
    showScreen('lobby');
    lobbyCode.innerText = code;
    renderSelection();
    
    // Reset selection state
    document.querySelectorAll('.player-box').forEach(el => el.classList.remove('ready'));
    myCharId = null;
    lobbyMsg.innerText = "Waiting for other players...";
});

// Socket: Update Players
socket.on('update_players', (players) => {
    // players is an array of objects
    const p1Box = document.getElementById('p1-box');
    const p2Box = document.getElementById('p2-box');
    const p1Name = document.getElementById('p1-name');
    const p2Name = document.getElementById('p2-name');

    // Reset view
    p1Box.style.opacity = 0.3;
    p2Box.style.opacity = 0.3;
    p1Name.innerText = "...";
    p2Name.innerText = "...";
    
    // Assume I am always P1 in my view? Or just list them? 
    // Let's list Player 1 as Me if possible, or just first in list.
    // Better: Find ME and put me in P1 box?
    
    const myPlayer = players.find(p => p.id === socket.id);
    const opponent = players.find(p => p.id !== socket.id);
    
    if (myPlayer) {
        p1Box.style.opacity = 1;
        p1Name.innerText = myPlayer.username; // + (myPlayer.ready ? " (READY)" : "");
        if (myPlayer.ready) p1Box.classList.add('ready');
        else p1Box.classList.remove('ready');
    }
    
    if (opponent) {
        p2Box.style.opacity = 1;
        p2Name.innerText = opponent.username;
        if (opponent.ready) p2Box.classList.add('ready');
        else p2Box.classList.remove('ready');
    }
    
    if (players.length === 2) {
        lobbyMsg.style.display = 'none';
        selectionArea.style.opacity = '1';
        selectionArea.style.pointerEvents = 'auto';
    } else {
        lobbyMsg.style.display = 'block';
        lobbyMsg.innerText = "Waiting for opponent...";
        selectionArea.style.opacity = '0.5';
        selectionArea.style.pointerEvents = 'none';
        // Remove P2 ready status if left
        p2Box.classList.remove('ready');
    }
});

socket.on('error_msg', (msg) => {
    if (!screens.setup.classList.contains('hidden')) {
        setupError.innerText = msg;
    } else {
        // Fallback if error occurs on other screens
        console.error(msg);
        alert(msg); // Only alert for critical disconnect/sync errors if absolutely needed
        location.reload();
    }
});


// Character Selection
function renderSelection() {
    selectionGrid.innerHTML = '';
    characters.forEach(char => {
        const el = document.createElement('div');
        el.className = 'char-item';
        el.style.backgroundColor = char.color || '#333';
        
        const img = document.createElement('img');
        img.src = char.img;
        img.loading = "lazy";
        img.onload = () => {
            el.style.backgroundColor = 'transparent'; // Clear bg on load
            el.classList.add('no-bg');
        };
        
        el.appendChild(img);
        
        el.onclick = () => {
            myCharId = char.id;
            // Visual Update
            document.querySelectorAll('.char-item').forEach(c => c.classList.remove('selected'));
            el.classList.add('selected');
            
            // Server Update
            socket.emit('pick_character', { roomCode, charId: char.id });
        };
        selectionGrid.appendChild(el);
    });
}


// --- GAME ---
const mySecretImg = document.getElementById('my-secret-img');
const gameBoard = document.getElementById('game-board');
const guessModal = document.getElementById('modal-guess');
const guessGrid = document.getElementById('guess-grid');

socket.on('game_start', () => {
    const char = characters.find(c => c.id === myCharId);
    if(char) mySecretImg.src = char.img;
    showScreen('game');
    renderBoard();
});

function renderBoard() {
    gameBoard.innerHTML = '';
    characters.forEach(char => {
        const card = document.createElement('div');
        card.className = 'card';
        card.style.backgroundColor = char.color || '#333';
        
        const img = document.createElement('img');
        img.src = char.img;
        img.loading = "lazy";
        img.onload = () => {
             card.style.backgroundColor = 'transparent';
             card.classList.add('no-bg');
        };
        
        const nameTag = document.createElement('div');
        nameTag.className = 'card-name';
        nameTag.innerText = char.name;

        card.appendChild(img);
        card.appendChild(nameTag);
        card.onclick = () => {
            card.classList.toggle('eliminated');
        };
        gameBoard.appendChild(card);
    });
}

// Guessing
const btnGuessMode = document.getElementById('btn-guess-mode');
const btnCloseGuess = document.getElementById('btn-close-guess');

btnGuessMode.onclick = () => {
    guessModal.classList.remove('hidden');
    renderGuessGrid();
};

btnCloseGuess.onclick = () => {
    guessModal.classList.add('hidden');
};

function renderGuessGrid() {
    guessGrid.innerHTML = '';
    characters.forEach(char => {
        const el = document.createElement('div');
        el.className = 'char-item';
        el.style.backgroundColor = char.color || '#333';
        el.innerHTML = `
            <img src="${char.img}" loading="lazy">
             <div style="position:absolute; bottom:0; width:100%; background:rgba(0,0,0,0.8); font-size:0.6rem; text-align:center;">${char.name}</div>
        `;
        
        el.onclick = () => {
            // No confirm dialog, just go? Or maybe a subtle one?
            // User requested "Remove ALL alerts". 
            // We'll treat the click as definitive.
            socket.emit('make_guess', { roomCode, targetId: char.id });
            guessModal.classList.add('hidden');
        };
        guessGrid.appendChild(el);
    });
}


// --- RESULTS ---
const resultTitle = document.getElementById('result-title');
const resultDesc = document.getElementById('result-desc');

socket.on('game_over', ({ winner }) => {
    showScreen('result');
    if (winner === socket.id) {
        resultTitle.innerText = "VICTORY";
        resultTitle.style.color = "var(--success)";
        resultDesc.innerText = "You found them!";
    } else {
        resultTitle.innerText = "DEFEAT";
        resultTitle.style.color = "var(--danger)";
        resultDesc.innerText = "Your opponent found you first.";
    }
});

socket.on('guess_result', ({ correct }) => {
    if (!correct) {
        // Non-intrusive notification?
        // Let's shake the board or something?
        // For now, maybe just a console log or a change in button text
        btnGuessMode.innerText = "WRONG GUESS! TRY AGAIN";
        btnGuessMode.style.background = "var(--danger)";
        setTimeout(() => {
            btnGuessMode.innerText = "MAKE A GUESS";
            btnGuessMode.style.background = "var(--btn-primary)";
        }, 2000);
    }
});

socket.on('opponent_left', () => {
   // User requested no alerts.
   // Show on screen overlay?
   // We'll redirect to home or show result status
   showScreen('result');
   resultTitle.innerText = "DISCONNECTED";
   resultTitle.style.color = "var(--text-secondary)";
   resultDesc.innerText = "Opponent left the game.";
});

document.getElementById('btn-home').onclick = () => location.reload();
