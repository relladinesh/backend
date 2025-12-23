import mongoose from 'mongoose';

const chatSchema = new mongoose.Schema({
  users: [{
    type: mongoose. Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  }],
  isGroupChat: {
    type:  Boolean,
    default: false,
  },
  groupName:  {
    type: String,
    default: '',
  },
  groupAdmin: {
    type: mongoose. Schema.Types.ObjectId,
    ref: 'User',
  },
  groupIcon: {
    type: String,
    default: '',
  },
  latestMessage: {
    text: String,
    sender: {
      type: mongoose.Schema. Types.ObjectId,
      ref: 'User',
    },
    createdAt: Date,
  },
}, {
  timestamps: true,
});

export default mongoose.model('Chat', chatSchema);