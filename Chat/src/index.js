import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import dotenv from 'dotenv';
import connectDb from './config/ConnectDb.js';
import Routes from '../routes/Routes.js';

dotenv.config();

const app = express();
const httpServer = createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin: ["http://localhost:5173", "http://localhost:3000"],
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization']
  },
  transports: ['websocket', 'polling'],
  pingTimeout: 60000,
  pingInterval: 25000,
});

const port = process.env.PORT || 5003;

app.use(cors({
  origin: ["http://localhost:5173", "http://localhost:3000"],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json());

// Attach Socket.IO to every request
app.use((req, res, next) => {
  req.io = io;
  next();
});

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'Chat Service',
    socketConnections: io.engine.clientsCount,
    rooms: Array.from(io.sockets.adapter.rooms.keys())
  });
});

// --- DEBUG FUNCTIONS ---
function printRoomMembers(chatId) {
  const socketsInRoom = io.sockets.adapter.rooms.get(chatId);
  if (socketsInRoom) {
    console.log(`🧑‍💻 Members in room ${chatId}:`, Array.from(socketsInRoom));
  } else {
    console.log(`🧑‍💻 Room ${chatId} is empty!`);
  }
}

// ========== SOCKET.IO CONNECTION HANDLING ==========
const onlineUsers = new Map(); // userId -> socketId

io.on('connection', (socket) => {
  console.log(`✅ Socket connected: ${socket.id}`);

  // User connects with their userId
  socket.on('user-online', (userId) => {
    console.log(`👤 User ${userId} is online with socket ${socket.id}`);
    onlineUsers.set(userId, socket.id);
    io.emit('user-status-changed', { userId, isOnline: true });
  });

  // --- JOIN CHAT ROOM ---
  socket.on('join-chat', (chatId) => {
    socket.join(chatId);
    console.log(`📥 Socket ${socket.id} JOINED chat room: ${chatId}`);
    printRoomMembers(chatId);
  });

  // --- LEAVE CHAT ROOM ---
  socket.on('leave-chat', (chatId) => {
    socket.leave(chatId);
    console.log(`📤 Socket ${socket.id} LEFT chat room: ${chatId}`);
    printRoomMembers(chatId);
  });

  // --- TYPING INDICATOR ---
  socket.on('typing', ({ chatId, userId, userName }) => {
    socket.to(chatId).emit('user-typing', { chatId, userId, userName });
  });

  socket.on('stop-typing', ({ chatId, userId }) => {
    socket.to(chatId).emit('user-stopped-typing', { chatId, userId });
  });

  // --- DISCONNECT ---
  socket.on('disconnect', () => {
    console.log(`❌ Socket disconnected: ${socket.id}`);
    for (const [userId, socketId] of onlineUsers.entries()) {
      if (socketId === socket.id) {
        onlineUsers.delete(userId);
        console.log(`👋 User ${userId} went offline`);
        io.emit('user-status-changed', { userId, isOnline: false });
        break;
      }
    }
  });
});

// --- API ENDPOINTS ---
app.get('/api/chat/online-users', (req, res) => {
  const onlineUsersList = Array.from(onlineUsers.keys());
  res.json({
    success: true,
    count: onlineUsersList.length,
    users: onlineUsersList
  });
});

app.get('/api/chat/user/:userId/online', (req, res) => {
  const { userId } = req.params;
  const isOnline = onlineUsers.has(userId);
  res.json({
    success: true,
    userId,
    isOnline,
    socketId: isOnline ? onlineUsers.get(userId) : null
  });
});

app.get('/api/chat/debug/rooms', (req, res) => {
  const rooms = Array.from(io.sockets.adapter.rooms.keys());
  const roomDetails = [];
  rooms.forEach(room => {
    const sockets = io.sockets.adapter.rooms.get(room);
    roomDetails.push({
      roomId: room,
      members: sockets ? sockets.size : 0
    });
  });
  res.json({
    success: true,
    totalRooms: rooms.length,
    rooms: roomDetails,
    onlineUsers: Array.from(onlineUsers.entries())
  });
});

// ========== START SERVER ==========
async function startServer() {
  try {
    await connectDb();
    console.log("✅ MongoDB connected");
    app.use('/api/chat', Routes);
    console.log('✅ Routes registered');

    httpServer.listen(port, () => {
      console.log('========================================');
      console.log(`🚀 Chat Service running on port ${port}`);
      console.log(`🔌 Socket.IO ready for connections`);
      console.log(`🔗 Health: http://localhost:${port}/health`);
      console.log(`🐛 Debug: http://localhost:${port}/api/chat/debug/rooms`);
      console.log('========================================');
    });
  } catch (error) {
    console.error("❌ Error:", error);
    process.exit(1);
  }
}

startServer();


export { io, onlineUsers };