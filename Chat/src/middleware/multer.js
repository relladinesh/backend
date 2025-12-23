import multer from 'multer';
import { CloudinaryStorage } from 'multer-storage-cloudinary';
import cloudinary from '../config/cloudinary.js';

// Storage for chat images
const storage = new CloudinaryStorage({
  cloudinary:  cloudinary,
  params: {
    folder: 'whatsapp-chat-images', // Cloudinary folder name
    allowed_formats: ['jpg', 'jpeg', 'png', 'gif', 'webp'],
    transformation: [
      { width: 1000, height: 1000, crop: 'limit' } // Max size
    ],
  },
});

// Storage for files (documents, videos, etc.)
const fileStorage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    folder: 'whatsapp-chat-files',
    allowed_formats: ['jpg', 'jpeg', 'png', 'gif', 'pdf', 'doc', 'docx', 'mp4', 'mp3'],
    resource_type: 'auto', // Automatically detect file type
  },
});

// Multer middleware for images
export const uploadImage = multer({
  storage:  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
  fileFilter:  (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed! '), false);
    }
  },
});

// Multer middleware for files
export const uploadFile = multer({
  storage: fileStorage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
});

export default { uploadImage, uploadFile };