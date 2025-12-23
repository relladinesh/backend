import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

const connectDb = async () => {
    const url = process.env.MONGODB_URI;
    if (!url) {
        throw new Error("MongoDB connection URL is not defined in environment variables");
    }

    try {
        // Set mongoose options
        mongoose.set('strictQuery', false);
        
        await mongoose.connect(url, {
            serverSelectionTimeoutMS: 30000,
            socketTimeoutMS: 45000,
            bufferCommands: false, // Disable buffering
        });

        // Wait for connection to be fully ready
        mongoose.connection.on('connected', () => {
            console.log('Mongoose connected to MongoDB');
        });

        mongoose.connection.on('error', (err) => {
            console.error('Mongoose connection error:', err);
        });

        mongoose.connection.on('disconnected', () => {
            console.log('Mongoose disconnected');
        });

        console.log("Connected to MongoDB successfully");
        
    } catch (error) {
        console.error("Error connecting to MongoDB:", error);
        throw error;
    }
};

export default connectDb;