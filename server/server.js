const http = require('http');
const { Server } = require('socket.io');
const dotenv = require('dotenv');
const app = require('./src/app');
const { setupProctoringSocket } = require('./src/socket/proctoringSocket');

dotenv.config();

const PORT = process.env.PORT || 5000;
const server = http.createServer(app);

// Initialize Socket.io (Signaling & Telemetry only - media stays WebRTC P2P)
const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    methods: ['GET', 'POST'],
    credentials: true
  }
});

// Configure WebRTC Proctoring Signaling Handlers
setupProctoringSocket(io);
app.set('io', io);

server.listen(PORT, () => {
  console.log(`=================================================`);
  console.log(` OEPS Backend Server Running on port ${PORT}`);
  console.log(` Health Check: http://localhost:${PORT}/api/health`);
  console.log(` Environment:  ${process.env.NODE_ENV || 'development'}`);
  console.log(`=================================================`);
});

module.exports = { server, io };
