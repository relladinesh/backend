import TryCatch from "../src/config/TryCatch.js";
import Message from "../model/Message.js";
import Chat from "../model/Chat.js";
import axios from "axios";

const USER_SERVICE_URL = process.env. USER_SERVICE_URL || 'http://localhost:5001';

const getUserDetails = async (userId) => {
  try {
    const response = await axios.get(`${USER_SERVICE_URL}/api/user/${userId}`);
    return response.data.user;
  } catch (error) {
    console.error('❌ Error fetching user:', error.message);
    return { _id: userId, name: 'Unknown', email: '' };
  }
};

// ========== ADD REACTION ==========
export const addReaction = TryCatch(async (req, res) => {
  const { messageId } = req.params;
  const { emoji } = req.body;
  const currentUserId = req.user._id || req.user.id;

  console.log('👍 Adding reaction:', emoji, 'to message:', messageId, 'by user:', currentUserId);

  // Validate emoji
  if (!emoji || typeof emoji !== 'string' || emoji.trim() === '') {
    return res.status(400).json({
      message: "Emoji is required",
    });
  }

  const message = await Message.findById(messageId);
  if (!message) {
    return res.status(404).json({ message: "Message not found" });
  }

  if (message.isDeleted) {
    return res.status(400).json({ message: "Cannot react to deleted message" });
  }

  // Check if user is participant in the chat
  const chat = await Chat.findById(message.chatId);
  if (!chat) {
    return res.status(404).json({ message: "Chat not found" });
  }

  const isParticipant = chat.users. some(
    userId => userId. toString() === currentUserId.toString()
  );

  if (!isParticipant) {
    return res.status(403).json({ message: "Not a participant in this chat" });
  }

  // Initialize reactions array if it doesn't exist
  if (!message.reactions) {
    message.reactions = [];
  }

  // Check if user already reacted
  const existingReactionIndex = message.reactions.findIndex(
    r => r.userId.toString() === currentUserId.toString()
  );

  if (existingReactionIndex > -1) {
    // Update existing reaction
    message.reactions[existingReactionIndex].emoji = emoji;
    message.reactions[existingReactionIndex].createdAt = new Date();
    console.log('✅ Reaction updated');
  } else {
    // Add new reaction
    message.reactions. push({
      userId: currentUserId,
      emoji,
      createdAt: new Date(),
    });
    console.log('✅ Reaction added');
  }

  await message.save();

  // Get user details for socket event
  const user = await getUserDetails(currentUserId. toString());

  // Emit socket event
  const io = req. io;
  if (io) {
    console.log('📡 Emitting reaction-added event');
    io.to(message.chatId.toString()).emit('reaction-added', {
      messageId,
      userId: currentUserId,
      userName: user.name,
      emoji,
      chatId: message.chatId,
      reactions: message.reactions,
    });
  }

  res.status(200).json({
    success: true,
    message: "Reaction added",
    reaction: {
      _id: message._id,
      reactions: message.reactions,
    },
  });
});

// ========== REMOVE REACTION ==========
export const removeReaction = TryCatch(async (req, res) => {
  const { messageId } = req.params;
  const currentUserId = req.user._id || req. user.id;

  console. log('🗑️ Removing reaction from message:', messageId);

  const message = await Message. findById(messageId);
  if (!message) {
    return res.status(404).json({ message: "Message not found" });
  }

  // Initialize reactions array if it doesn't exist
  if (!message.reactions) {
    message.reactions = [];
  }

  // Remove user's reaction
  message.reactions = message.reactions.filter(
    r => r.userId.toString() !== currentUserId.toString()
  );

  await message.save();

  // Emit socket event
  const io = req.io;
  if (io) {
    console.log('📡 Emitting reaction-removed event');
    io.to(message. chatId.toString()).emit('reaction-removed', {
      messageId,
      userId: currentUserId,
      chatId: message. chatId,
      reactions: message.reactions,
    });
  }

  console.log('✅ Reaction removed');

  res.status(200).json({
    success: true,
    message: "Reaction removed",
    reactions: message. reactions,
  });
});

// ========== GET REACTIONS FOR MESSAGE ==========
export const getReactions = TryCatch(async (req, res) => {
  const { messageId } = req. params;
  const currentUserId = req.user._id || req.user.id;

  const message = await Message.findById(messageId).lean();
  if (!message) {
    return res.status(404).json({ message: "Message not found" });
  }

  // Check if user is participant
  const chat = await Chat.findById(message.chatId);
  if (!chat) {
    return res.status(404).json({ message: "Chat not found" });
  }

  const isParticipant = chat. users.some(
    userId => userId.toString() === currentUserId.toString()
  );

  if (!isParticipant) {
    return res.status(403).json({ message: "Access denied" });
  }

  // Enrich reactions with user details
  const enrichedReactions = await Promise.all(
    (message.reactions || []).map(async (reaction) => {
      const user = await getUserDetails(reaction.userId.toString());
      return {
        userId: reaction.userId,
        userName: user.name,
        userEmail: user. email,
        emoji: reaction. emoji,
        createdAt:  reaction.createdAt,
      };
    })
  );

  // Group reactions by emoji
  const reactionCounts = {};
  enrichedReactions.forEach(r => {
    if (! reactionCounts[r.emoji]) {
      reactionCounts[r.emoji] = {
        emoji: r.emoji,
        count: 0,
        users: [],
      };
    }
    reactionCounts[r.emoji].count++;
    reactionCounts[r.emoji]. users.push({
      id: r.userId,
      name: r.userName,
    });
  });

  res.status(200).json({
    success: true,
    messageId,
    reactions: enrichedReactions,
    reactionCounts:  Object.values(reactionCounts),
    totalReactions: enrichedReactions.length,
  });
});