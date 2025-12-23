import amqp from "amqplib";
import dotenv from "dotenv";

dotenv.config();

let channel;

/**
 * Connect to RabbitMQ (Cloud / LavinMQ)
 */
export const connectRabbitMQ = async () => {
  try {
    const connection = await amqp.connect(process.env.RABBITMQ_URL); // Cloud URL
    channel = await connection.createChannel();

    console.log("✅✅ Connected to RabbitMQ Cloud!");

    // Optional: catch connection close
    connection.on("close", () => {
      console.error("❌ RabbitMQ connection closed!");
      process.exit(1);
    });

    connection.on("error", (err) => {
      console.error("❌ RabbitMQ connection error:", err);
    });

    return channel;
  } catch (error) {
    console.error("Failed to connect to RabbitMQ:", error.message);
    process.exit(1);
  }
};

/**
 * Publish data to a queue
 */
export const publishToQueue = async (queueName, data) => {
  if (!channel) {
    throw new Error("RabbitMQ channel is not established. Call connectRabbitMQ first.");
  }

  await channel.assertQueue(queueName, { durable: true });
  channel.sendToQueue(queueName, Buffer.from(JSON.stringify(data)), {
    persistent: true,
  });

  console.log(`📤 Message sent to queue "${queueName}"`);
};
