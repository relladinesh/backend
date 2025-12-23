import jwt from 'jsonwebtoken';
import axios from 'axios';

const USER_SERVICE_URL = process.env.USER_SERVICE_URL || 'http://localhost:5000';

// ✅ Update last seen in User service
const updateUserLastSeen = async (userId) => {
  try {
    await axios.put(`${USER_SERVICE_URL}/api/users/user/${userId}/last-seen`);
    console.log(`⏰ Updated last seen for user:  ${userId}`);
  } catch (error) {
    console.error('❌ Error updating last seen:', error. message);
  }
};

// ✅ Socket authentication middleware
export const socketAuthMiddleware = (socket, next) => {
  const token = socket.handshake.auth.token;

  if (!token) {
    console.warn('⚠️ Socket connection without token');
    // Allow connection without auth for now (can be changed later)
    return next();
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    socket.userId = decoded.id || decoded._id;
    socket.userName = decoded.name;
    socket.userEmail = decoded.email;
    console.log(`✅ Socket authenticated: ${socket.userName} (${socket.userId})`);
    next();
  } catch (error) {
    console.error('❌ Socket auth error:', error.message);
    // Allow connection even if token is invalid (optional)
    next();
  }
};

// ✅ Socket event handlers
export const setupSocketHandlers = (io) => {
  const onlineUsers = new Map(); // userId -> socketId

  io.on('connection', async (socket) => {
    console.log(`🔌 New socket connection: ${socket.id}`);

    // ========== USER ONLINE ==========
    socket.on('user-online', async (userId) => {
      socket.userId = userId;
      onlineUsers.set(userId, socket.id);

      console.log(`✅ User ${userId} is online (socket:  ${socket.id})`);

      // Join user's personal room
      socket. join(userId);

      // Update last seen in User service
      await updateUserLastSeen(userId);

      // Broadcast online status
      io.emit('user-status-changed', {
        userId,
        isOnline: true,
        timestamp: new Date(),
      });

      // Send back confirmation
      socket.emit('connection-confirmed', {
        userId,
        socketId: socket.id,
        onlineCount: onlineUsers.size,
      });
    });

    // ========== JOIN CHAT ROOM ==========
    socket.on('join-chat', (chatId) => {
      socket.join(chatId);
      console.log(`📥 Socket ${socket.id} joined chat: ${chatId}`);

      // Get room size
      const roomSize = io.sockets.adapter.rooms. get(chatId)?.size || 0;
      console.log(`👥 Chat ${chatId} now has ${roomSize} members`);

      // Notify others in the chat
      socket.to(chatId).emit('user-joined-chat', {
        userId:  socket.userId,
        chatId,
        timestamp: new Date(),
      });
    });

    // ========== LEAVE CHAT ROOM ==========
    socket.on('leave-chat', (chatId) => {
      socket.leave(chatId);
      console.log(`📤 Socket ${socket.id} left chat: ${chatId}`);

      socket.to(chatId).emit('user-left-chat', {
        userId: socket.userId,
        chatId,
      });
    });

    // ========== TYPING INDICATOR ==========
    socket.on('typing-start', ({ chatId, userName }) => {
      console.log(`⌨️ ${userName || socket.userId} is typing in ${chatId}`);
      socket.to(chatId).emit('user-typing', {
        userId:  socket.userId,
        userName: userName || socket.userName,
        chatId,
      });
    });

    socket.on('typing-stop', ({ chatId }) => {
      socket.to(chatId).emit('user-stopped-typing', {
        userId: socket.userId,
        chatId,
      });
    });

    // ========== MESSAGE SEEN ==========
    socket.on('message-seen', ({ chatId, messageIds }) => {
      console.log(`👀 User ${socket.userId} saw messages in chat ${chatId}`);
      
      socket.to(chatId).emit('messages-seen', {
        userId: socket.userId,
        userName: socket.userName,
        chatId,
        messageIds,
        seenAt: new Date(),
      });
    });

    // ========== USER ACTIVITY (Heartbeat) ==========
    socket.on('user-activity', async () => {
      if (socket.userId) {
        await updateUserLastSeen(socket.userId);
        console.log(`💓 Heartbeat from user ${socket.userId}`);
      }
    });

    // ========== DISCONNECT ==========
    socket.on('disconnect', async () => {
      console.log(`❌ Socket disconnected: ${socket.id}`);

      if (socket.userId) {
        // Remove from online users
        onlineUsers.delete(socket.userId);

        // Update last seen
        await updateUserLastSeen(socket.userId);

        // Broadcast offline status
        io.emit('user-status-changed', {
          userId: socket.userId,
          isOnline: false,
          lastSeen: new Date(),
        });

        console.log(`👋 User ${socket.userId} went offline`);
      }
    });
  });

  // Return online users map for API access
  return onlineUsers;
};