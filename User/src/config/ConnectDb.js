import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();
const connectDb =async()=>{
    const url=process.env.MONGODB_URI;
    if(!url){
        throw new Error("MongoDB connection URL is not defined in environment variables");
    }
    try{
        await mongoose.connect(url);
        console.log("Connected to MongoDB successfully");
    }
    catch(error){
        console.error("Error connecting to MongoDB:",error);
        throw error;
    }
}

export default connectDb;