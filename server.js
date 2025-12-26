const express = require('express');
const app = express();
const http = require('http');
const server = http.createServer(app);
const { Server } = require("socket.io");

const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

const port = 3000;

app.use(express.static('public'));

app.get('/', (req, res) => {
  res.sendFile(__dirname + '/public/index.html');
});

// Game State
const lobbies = {};

io.on('connection', (socket) => {
    console.log(`Socket connected: ${socket.id}`);

    socket.on('join_lobby', ({ roomCode, username }) => {
        const code = roomCode.toUpperCase();
        socket.join(code);
        
        if (!lobbies[code]) {
            lobbies[code] = {
                players: [],
                status: 'waiting'
            };
        }

        const lobby = lobbies[code];
        
        // Check if player is already in?
        const existingPlayer = lobby.players.find(p => p.id === socket.id);
        if (!existingPlayer) {
            // Limit to 2
            if (lobby.players.length >= 2) {
                socket.emit('error_msg', 'Lobby is full');
                return;
            }
            // Add player with name
            lobby.players.push({ 
                id: socket.id, 
                username: username || 'Player', 
                ready: false, 
                character: null 
            });
        }
        
        socket.emit('joined_lobby', code);
        // Send full player list so we can show names
        io.to(code).emit('update_players', lobby.players);

        console.log(`User ${username} joined room ${code}`);
    });

    socket.on('pick_character', ({ roomCode, charId }) => {
        const code = roomCode.toUpperCase();
        const lobby = lobbies[code];
        if (!lobby) return;

        const player = lobby.players.find(p => p.id === socket.id);
        if (player) {
            player.character = charId;
            player.ready = true;
        }

        // Check if both ready
        if (lobby.players.length === 2 && lobby.players.every(p => p.ready)) {
            io.to(code).emit('game_start');
        }
    });

    socket.on('make_guess', ({ roomCode, targetId }) => {
        const code = roomCode.toUpperCase();
        const lobby = lobbies[code];
        if (!lobby) return;

        const opponent = lobby.players.find(p => p.id !== socket.id);
        if (opponent) {
            if (opponent.character === targetId) {
                io.to(code).emit('game_over', { winner: socket.id });
                lobby.players = []; // Reset
                delete lobbies[code];
            } else {
                socket.emit('guess_result', { correct: false });
            }
        }
    });
    
    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
        for (const code in lobbies) {
            const lobby = lobbies[code];
            const index = lobby.players.findIndex(p => p.id === socket.id);
            if (index !== -1) {
                lobby.players.splice(index, 1);
                io.to(code).emit('update_players', lobby.players);
                io.to(code).emit('opponent_left');
                
                if (lobby.players.length === 0) {
                    delete lobbies[code];
                }
            }
        }
    });
});

server.listen(port, () => {
  console.log(`Server running on port ${port}`);
  console.log('Socket.IO is ready.');
});
