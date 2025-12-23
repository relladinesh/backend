import express from "express";
import dotenv from "dotenv";
import { startSendOtpConsumer } from "./consumer.js";

dotenv.config();

const app=express();
const port=process.env.PORT;
startSendOtpConsumer();
app.listen(port,()=>{
    console.log(`✅Mail Service is running on port ${port}`);
})