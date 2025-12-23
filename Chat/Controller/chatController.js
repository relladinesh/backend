import TryCatch from "../src/config/TryCatch.js";
import Chat from "../model/Chat.js";
import axios from "axios";

const USER_SERVICE_URL = process.env.USER_SERVICE_URL || 'http://localhost:5000';

// Helper to get user details
const getUserDetails = async (userId) => {
  try {
    const response = await axios.get(`${USER_SERVICE_URL}/api/users/user/${userId}`);
    return response.data.user;
  } catch (error) {
    console.error('❌ Error fetching user:', error.message);
    return { _id: userId, name: 'Unknown', email: '' };
  }
};

// ========== CREATE ONE-ON-ONE CHAT ==========
export const createChat = TryCatch(async (req, res) => {
  const { userId } = req.body; // Other user ID
  const currentUserId = req.user._id;

  console.log('💬 Creating chat between:', currentUserId, 'and', userId);

  if (!userId) {
    return res.status(400).json({
      message: "User ID is required",
    });
  }

  if (userId === currentUserId. toString()) {
    return res.status(400).json({
      message: "Cannot create chat with yourself",
    });
  }

  // Check if chat already exists
  let chat = await Chat.findOne({
    isGroupChat: false,
    users: { $all: [currentUserId, userId], $size: 2 }
  });

  if (chat) {
    console.log('✅ Chat already exists:', chat._id);
    
    // Get user details
    const otherUser = await getUserDetails(userId);
    
    return res. status(200).json({
      success: true,
      message: "Chat already exists",
      chat: {
        ... chat.toObject(),
        otherUser: {
          id: otherUser._id,
          name: otherUser.name,
          email: otherUser.email,
        }
      },
    });
  }

  // Create new chat
  chat = await Chat.create({
    users: [currentUserId, userId],
    isGroupChat: false,
  });

  console.log('✅ New chat created:', chat._id);

  // Get user details
  const otherUser = await getUserDetails(userId);

  res.status(201).json({
    success: true,
    message: "Chat created successfully",
    chat: {
      ...chat. toObject(),
      otherUser: {
        id: otherUser._id,
        name: otherUser.name,
        email: otherUser.email,
      }
    },
  });
});

// ========== CREATE GROUP CHAT ==========
export const createGroupChat = TryCatch(async (req, res) => {
  const { userIds, groupName } = req.body; // Array of user IDs
  const currentUserId = req. user._id;

  console. log('👥 Creating group chat:', groupName);
  console.log('👥 Users:', userIds);

  if (!userIds || ! Array.isArray(userIds) || userIds.length < 2) {
    return res.status(400).json({
      message: "At least 2 other users are required for a group chat",
    });
  }

  if (!groupName || groupName.trim() === '') {
    return res.status(400).json({
      message: "Group name is required",
    });
  }

  // Add current user to the group
  const allUsers = [currentUserId, ...userIds];

  // Remove duplicates
  const uniqueUsers = [... new Set(allUsers)];

  if (uniqueUsers.length < 3) {
    return res.status(400).json({
      message: "Group chat needs at least 3 users",
    });
  }

  // Create group chat
  const groupChat = await Chat.create({
    users: uniqueUsers,
    isGroupChat: true,
    groupName:  groupName.trim(),
    groupAdmin: currentUserId,
  });

  console.log('✅ Group chat created:', groupChat._id);

  // Get all user details
  const usersPromises = uniqueUsers.map(userId => getUserDetails(userId. toString()));
  const users = await Promise.all(usersPromises);

  res.status(201).json({
    success: true,
    message: "Group chat created successfully",
    chat: {
      ...groupChat.toObject(),
      members: users.map(u => ({
        id: u._id,
        name: u. name,
        email: u. email,
      })),
    },
  });
});

// ========== GET ALL CHATS (ONE-ON-ONE + GROUPS) ==========
export const getAllChats = TryCatch(async (req, res) => {
  const currentUserId = req.user._id;

  console.log('📋 Fetching all chats for user:', currentUserId);

  // Find all chats where user is a participant
  const chats = await Chat.find({
    users: currentUserId,
  })
    .sort({ updatedAt: -1 })
    .lean();

  console.log(`✅ Found ${chats.length} chats`);

  // Enrich chats with user details
  const enrichedChats = await Promise.all(
    chats.map(async (chat) => {
      if (chat.isGroupChat) {
        // Group chat - get all members
        const membersPromises = chat.users.map(userId => getUserDetails(userId.toString()));
        const members = await Promise. all(membersPromises);

        return {
          ...chat,
          type: 'group',
          name: chat.groupName,
          icon: chat.groupIcon,
          members: members.map(m => ({
            id: m._id,
            name: m. name,
            email: m. email,
          })),
          memberCount: members.length,
        };
      } else {
        // One-on-one chat - get other user
        const otherUserId = chat.users.find(
          userId => userId.toString() !== currentUserId.toString()
        );
        const otherUser = await getUserDetails(otherUserId.toString());
        console.log("uwihdxhb" + otherUser)

        return {
          ...chat,
          type: 'direct',
          name: otherUser.name,
          otherUser: {
            id:  otherUser._id,
            name: otherUser.name,
            email: otherUser.email,
          },
        };
      }
    })
  );

  res.status(200).json({
    success: true,
    count: enrichedChats.length,
    chats: enrichedChats,
  });
});

// ========== UPDATE GROUP CHAT ==========
export const updateGroupChat = TryCatch(async (req, res) => {
  const { chatId } = req.params;
  const { groupName, groupIcon } = req.body;
  const currentUserId = req. user._id;

  console. log('✏️ Updating group chat:', chatId);

  const chat = await Chat.findById(chatId);

  if (!chat) {
    return res.status(404).json({ message: "Chat not found" });
  }

  if (! chat.isGroupChat) {
    return res.status(400).json({ message: "Not a group chat" });
  }

  if (chat.groupAdmin.toString() !== currentUserId.toString()) {
    return res.status(403).json({ message: "Only admin can update group" });
  }

  if (groupName) chat.groupName = groupName. trim();
  if (groupIcon) chat.groupIcon = groupIcon;

  await chat.save();

  console.log('✅ Group chat updated');

  res.status(200).json({
    success: true,
    message: "Group updated successfully",
    chat,
  });
});

// ========== ADD USER TO GROUP ==========
export const addUserToGroup = TryCatch(async (req, res) => {
  const { chatId, userId } = req.body;
  const currentUserId = req.user._id;

  console.log('➕ Adding user to group:', userId, '→', chatId);

  const chat = await Chat.findById(chatId);

  if (!chat) {
    return res.status(404).json({ message: "Chat not found" });
  }

  if (!chat.isGroupChat) {
    return res.status(400).json({ message: "Not a group chat" });
  }

  if (chat.groupAdmin.toString() !== currentUserId.toString()) {
    return res.status(403).json({ message: "Only admin can add users" });
  }

  if (chat.users.includes(userId)) {
    return res.status(400).json({ message: "User already in group" });
  }

  chat.users.push(userId);
  await chat.save();

  const addedUser = await getUserDetails(userId);

  console.log('✅ User added to group');

  res.status(200).json({
    success: true,
    message: "User added to group",
    addedUser:  {
      id: addedUser._id,
      name: addedUser.name,
      email: addedUser.email,
    },
  });
});

// ========== REMOVE USER FROM GROUP ==========
export const removeUserFromGroup = TryCatch(async (req, res) => {
  const { chatId, userId } = req.body;
  const currentUserId = req.user._id;

  console.log('➖ Removing user from group:', userId, '←', chatId);

  const chat = await Chat.findById(chatId);

  if (!chat) {
    return res.status(404).json({ message: "Chat not found" });
  }

  if (!chat.isGroupChat) {
    return res.status(400).json({ message: "Not a group chat" });
  }

  if (chat.groupAdmin.toString() !== currentUserId.toString()) {
    return res.status(403).json({ message: "Only admin can remove users" });
  }

  if (userId === chat.groupAdmin.toString()) {
    return res.status(400).json({ message: "Cannot remove admin" });
  }

  chat.users = chat.users.filter(u => u.toString() !== userId);
  await chat.save();

  console.log('✅ User removed from group');

  res.status(200).json({
    success: true,
    message: "User removed from group",
  });
});

// ========== LEAVE GROUP ==========
export const leaveGroup = TryCatch(async (req, res) => {
  const { chatId } = req.params;
  const currentUserId = req.user._id;

  console.log('🚪 User leaving group:', currentUserId, '←', chatId);

  const chat = await Chat.findById(chatId);

  if (!chat) {
    return res.status(404).json({ message: "Chat not found" });
  }

  if (!chat.isGroupChat) {
    return res.status(400).json({ message: "Not a group chat" });
  }

  if (chat.groupAdmin.toString() === currentUserId.toString()) {
    return res.status(400).json({ 
      message: "Admin cannot leave.  Transfer admin rights first or delete the group" 
    });
  }

  chat.users = chat.users.filter(u => u.toString() !== currentUserId.toString());
  await chat.save();

  console.log('✅ User left group');

  res.status(200).json({
    success: true,
    message: "Left group successfully",
  });
});