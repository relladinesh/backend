import dotenv from 'dotenv';
import express from 'express';
import connectDb from './config/ConnectDb.js';
import {createClient} from 'redis'
import userRotes from './Routes/User.js';
import {connectRabbitMQ} from './config/rabbitmq.js'; 
import cors from 'cors';
dotenv.config();

const PORT = process.env.PORT ;

const app = express();
app.use(express.json());

// Your middleware and routes here
connectDb();
connectRabbitMQ();

export const redisClient = createClient({
  url: process.env.REDIS_URL
});

redisClient.connect().then(() => console.log("Connected to Redis successfully")).catch(console.error);

app.use(cors());
app.use('/api/users', userRotes);

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});