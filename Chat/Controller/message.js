import TryCatch from "../src/config/TryCatch.js";
import Message from "../model/Message.js";
import Chat from "../model/Chat.js";
import cloudinary from "../src/config/Cloudinary.js";
import axios from "axios";

const USER_SERVICE_URL = process. env.USER_SERVICE_URL || 'http://localhost:5000';

const getUserDetails = async (userId) => {
  try {
    const response = await axios. get(`${USER_SERVICE_URL}/api/users/user/${userId}`);
    return response.data.user;
  } catch (error) {
    console.error('❌ Error fetching user:', error.message);
    return { _id: userId, name:  'Unknown', email:  '' };
  }
};

// ========== SEND MESSAGE WITH SOCKET.IO ==========
export const sendMessage = TryCatch(async (req, res) => {
  console.log('=== SEND MESSAGE DEBUG ===');
  console.log('📦 req.body:', req.body);
  console.log('📎 req.file:', req. file);
  console.log('👤 User ID:', req.user?._id || req.user?.id);
  
  if (!req.body || Object.keys(req.body).length === 0) {
    return res.status(400).json({
      success: false,
      message: "Request body is missing",
    });
  }

  const chatId = req.body?.chatId;
  const text = req.body?.text;
  const messageType = req.body?.messageType || 'text';
  const senderId = req.user?._id || req.user?.id;

  if (!chatId) {
    return res.status(400).json({ 
      success: false,
      message: "Chat ID is required" 
    });
  }

  if (!text && ! req.file) {
    return res.status(400).json({ 
      success: false,
      message: "Message must contain text or image" 
    });
  }

  const chat = await Chat.findById(chatId);
  if (!chat) {
    return res.status(404).json({ 
      success: false,
      message: "Chat not found" 
    });
  }

  const isParticipant = chat.users.some(
    userId => userId.toString() === senderId.toString()
  );

  if (!isParticipant) {
    return res.status(403).json({ 
      success: false,
      message: "Not a participant" 
    });
  }

  // Create message data
  const messageData = {
    chatId,
    sender: senderId,
    messageType,
    seenBy: [],
    isDeleted:  false,
  };

  if (messageType === 'text' && text) {
    messageData.text = text;
  }

  if (req.file) {
    messageData.image = {
      url: req.file.path,
      publicId: req.file.filename,
    };
    messageData.text = text || '';
    messageData.messageType = 'image';
  }

  // Create message
  const message = await Message.create(messageData);
  console.log('✅ Message created:', message._id);

  // Update chat's latest message
  const latestMessageText = 
    messageType === 'image' ?  '📷 Image' : 
    messageType === 'file' ? `📎 ${req.file?. originalname || 'File'}` :
    text;

  await Chat.findByIdAndUpdate(chatId, {
    latestMessage: {
      text: latestMessageText,
      sender:  senderId,
      createdAt: new Date(),
    },
    updatedAt: new Date(),
  });

  // Get sender details
  const senderDetails = await getUserDetails(senderId);

  const enrichedMessage = {
    ...message. toObject(),
    senderName: senderDetails.name,
    senderEmail: senderDetails.email,
  };

  // ========== EMIT SOCKET EVENT ==========
  const io = req.io;
  if (io) {
    console.log('📡 Socket.IO instance found');
    console.log('📡 Emitting new-message to chat room:', chatId);
    console.log('👥 Chat participants:', chat.users.map(u => u. toString()));
    
    // ✅ Emit to chat room (MAIN EVENT)
    io.to(chatId).emit('new-message', enrichedMessage);
    
    // ✅ Also emit alternative event name for compatibility
    io.to(chatId).emit('newMessage', enrichedMessage);
    
    console.log('✅ Socket events emitted successfully');
    
    // Debug: Check active rooms
    const rooms = Array.from(io.sockets.adapter.rooms.keys());
    console.log('📊 Active rooms:', rooms);
    
  } else {
    console.error('❌ Socket.IO instance NOT found on req. io');
  }

  res.status(201).json({
    success: true,
    message: enrichedMessage,
  });
});

// ========== GET MESSAGES ==========
export const getMessages = TryCatch(async (req, res) => {
  const { chatId } = req.params;
  const currentUserId = req.user._id || req.user.id;

  const chat = await Chat.findById(chatId);
  if (!chat) {
    return res.status(404).json({ 
      success: false,
      message: "Chat not found" 
    });
  }

  const isParticipant = chat.users.some(
    userId => userId.toString() === currentUserId.toString()
  );

  if (!isParticipant) {
    return res.status(403).json({ 
      success: false,
      message:  "Access denied" 
    });
  }

  const messages = await Message.find({ chatId, isDeleted: false })
    .sort({ createdAt: 1 })
    .lean();

  const userIds = [... new Set(messages.map(msg => msg.sender.toString()))];
  const userDetailsPromises = userIds.map(userId => getUserDetails(userId));
  const usersArray = await Promise.all(userDetailsPromises);
  
  const usersMap = {};
  usersArray.forEach(user => {
    usersMap[user._id.toString()] = user;
  });

  const participantsPromises = chat. users.map(userId => getUserDetails(userId.toString()));
  const participants = await Promise.all(participantsPromises);
  
  const receiver = participants.find(p => p._id.toString() !== currentUserId.toString());

  const enrichedMessages = messages. map(msg => {
    const sender = usersMap[msg. sender.toString()] || { name: 'Unknown', email: '' };
    
    return {
      ...msg,
      senderName: sender.name,
      senderEmail: sender.email,
      receiverName: receiver?.name || 'Unknown',
      receiverEmail: receiver?.email || '',
      isMine: msg.sender.toString() === currentUserId.toString(),
    };
  });

  res.status(200).json({
    success: true,
    count: enrichedMessages.length,
    messages: enrichedMessages,
    participants:  participants.map(p => ({
      id: p._id,
      name: p.name,
      email: p.email,
    })),
    currentUser: {
      id: currentUserId,
      name: usersMap[currentUserId.toString()]?.name || 'You',
    },
  });
});

// ========== MARK AS SEEN WITH SOCKET ==========
export const markAsSeen = TryCatch(async (req, res) => {
  const { chatId } = req.params;
  const { messageIds } = req. body;
  const currentUserId = req.user._id || req.user.id;

  console.log(`👀 Mark as seen - Chat: ${chatId}, User: ${currentUserId}`);

  const chat = await Chat.findById(chatId);
  
  if (!chat) {
    return res.status(404).json({ 
      success: false,
      message: "Chat not found" 
    });
  }

  const isParticipant = chat.users.some(
    userId => userId.toString() === currentUserId.toString()
  );

  if (!isParticipant) {
    return res.status(403).json({ 
      success: false,
      message: "Not a participant" 
    });
  }

  const query = {
    chatId,
    sender: { $ne: currentUserId },
    'seenBy.userId': { $ne: currentUserId },
    isDeleted: false,
  };

  if (messageIds && Array.isArray(messageIds) && messageIds.length > 0) {
    query._id = { $in: messageIds };
  }

  const result = await Message.updateMany(
    query,
    {
      $push: {
        seenBy:  {
          userId: currentUserId,
          seenAt: new Date(),
        },
      },
    }
  );

  console.log(`✅ Marked ${result.modifiedCount} messages as seen`);

  // ========== EMIT SOCKET EVENT ==========
  const io = req. io;
  if (io) {
    console.log('📡 Emitting messages-seen event to chat:', chatId);
    
    const user = await getUserDetails(currentUserId.toString());
    
    // ✅ Get the updated messages with seenBy
    const updatedMessages = await Message.find({
      chatId,
      sender: { $ne: currentUserId },
      isDeleted: false,
    }).lean();
    
    // Emit with both event names
    io.to(chatId).emit('messages-seen', {
      userId: currentUserId,
      userName: user.name,
      chatId,
      messageIds,
      seenAt: new Date(),
      messages: updatedMessages
    });
    
    io.to(chatId).emit('messagesSeen', {
      userId:  currentUserId,
      chatId,
      seenAt: new Date()
    });
    
    console.log('✅ messages-seen event emitted');
  }

  res.status(200).json({
    success: true,
    markedCount: result.modifiedCount,
    message: `${result.modifiedCount} messages marked as seen`,
  });
});

// ========== DELETE MESSAGE WITH SOCKET ==========
export const deleteMessage = TryCatch(async (req, res) => {
  const { messageId } = req.params;
  const currentUserId = req.user._id || req.user.id;

  const message = await Message.findById(messageId);
  if (!message) {
    return res.status(404).json({ 
      success: false,
      message: "Message not found" 
    });
  }

  if (message.sender. toString() !== currentUserId.toString()) {
    return res.status(403).json({ 
      success: false,
      message:  "You can only delete your own messages" 
    });
  }

  if (message.image?. publicId) {
    try {
      await cloudinary.uploader.destroy(message.image.publicId);
      console.log('✅ Image deleted from Cloudinary');
    } catch (error) {
      console.error('❌ Cloudinary delete error:', error. message);
    }
  }

  message.isDeleted = true;
  await message.save();

  console.log(`🗑️ Message ${messageId} marked as deleted`);

  // ========== EMIT SOCKET EVENT ==========
  const io = req. io;
  if (io) {
    console.log('📡 Emitting message-deleted event to chat:', message.chatId);
    
    io.to(message.chatId. toString()).emit('message-deleted', {
      messageId,
      chatId: message.chatId,
      deletedBy: currentUserId
    });
    
    io.to(message.chatId. toString()).emit('messageDeleted', {
      messageId,
      chatId: message.chatId,
    });
    
    console.log('✅ message-deleted event emitted');
  }

  res.status(200).json({
    success: true,
    message: "Message deleted successfully",
  });
});

// ========== GET MESSAGE SEEN STATUS ==========
export const getMessageSeenStatus = TryCatch(async (req, res) => {
  const { messageId } = req.params;
  const message = await Message.findById(messageId).lean();
  
  if (!message) {
    return res.status(404).json({ 
      success: false,
      message: "Message not found" 
    });
  }

  const seenByDetails = await Promise.all(
    (message.seenBy || []).map(async (seen) => {
      const user = await getUserDetails(seen.userId.toString());
      return {
        userId: seen. userId,
        userName: user. name,
        userEmail: user.email,
        seenAt: seen.seenAt,
      };
    })
  );

  const sender = await getUserDetails(message.sender.toString());

  res.status(200).json({
    success: true,
    messageId: message._id,
    sender: {
      id: message.sender,
      name: sender.name,
      email: sender.email,
    },
    seenBy: seenByDetails,
    seenCount: seenByDetails.length,
    isSeen: seenByDetails.length > 0,
  });
});