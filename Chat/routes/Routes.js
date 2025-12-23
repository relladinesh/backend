import express from 'express';
import { 
  createChat, 
  createGroupChat,
  getAllChats,
  updateGroupChat,
  addUserToGroup,
  removeUserFromGroup,
  leaveGroup
} from '../Controller/chatController.js';
import { 
  sendMessage, 
  getMessages, 
  deleteMessage,
  markAsSeen,
  getMessageSeenStatus
} from '../Controller/message.js';
import {
  addReaction,
  removeReaction,
  getReactions
} from '../Controller/reactionController.js';
import { isAuth } from '../src/middleware/isAuth.js';
import { uploadImage } from '../src/middleware/multer.js';

const Router = express.Router();

// ========== CHAT ROUTES ==========
Router.post('/createChat', isAuth, createChat);               // Create 1-on-1 chat
Router.post('/createGroup', isAuth, createGroupChat);         // Create group chat
Router.get('/chats', isAuth, getAllChats);                    // Get all user's chats
Router.put('/group/:chatId', isAuth, updateGroupChat);        // Update group info
Router.post('/group/add', isAuth, addUserToGroup);            // Add user to group
Router. post('/group/remove', isAuth, removeUserFromGroup);    // Remove user from group
Router.post('/group/:chatId/leave', isAuth, leaveGroup);      // Leave group

// ========== MESSAGE ROUTES ==========
Router. post('/message/text', isAuth, sendMessage);                              // Send text message
Router.post('/message/image', isAuth, uploadImage. single('image'), sendMessage); // Send image message
Router.get('/messages/:chatId', isAuth, getMessages);                           // Get chat messages
Router.delete('/message/:messageId', isAuth, deleteMessage);                    // Delete message
Router.patch('/messages/:chatId/seen', isAuth, markAsSeen);                     // Mark messages as seen ✓✓
Router.get('/message/:messageId/seen-status', isAuth, getMessageSeenStatus);    // Get seen status

// ========== REACTION ROUTES ==========
Router.post('/message/:messageId/reaction', isAuth, addReaction);      // Add reaction emoji
Router.delete('/message/:messageId/reaction', isAuth, removeReaction); // Remove reaction
Router.get('/message/:messageId/reactions', isAuth, getReactions);     // Get all reactions

export default Router;