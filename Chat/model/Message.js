import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema(
  {
    chatId:  {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Chat',
      required: true,
    },
    sender: {
      type:  mongoose.Schema.Types.ObjectId,
      required: true,
    },
    text: {
      type: String,
      default: '',
    },
    messageType: {
      type: String,
      enum: ['text', 'image', 'file'],
      default: 'text',
    },
    image: {
      url: String,
      publicId: String,
    },
    // ✅ ADD THIS
    reactions: [
      {
        userId: {
          type: mongoose.Schema. Types.ObjectId,
          required: true,
        },
        emoji: {
          type: String,
          required: true,
        },
        createdAt:  {
          type: Date,
          default: Date.now,
        },
      },
    ],
    seenBy: [
      {
        userId: {
          type: mongoose.Schema.Types.ObjectId,
          required: true,
        },
        seenAt: {
          type:  Date,
          default: Date. now,
        },
      },
    ],
    isDeleted: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model('Message', messageSchema);