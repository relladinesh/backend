import amqp from "amqplib";
import nodemailer from "nodemailer";
import dotenv from "dotenv";

dotenv.config();

export const startSendOtpConsumer = async () => {
  try {
    // Connect to RabbitMQ Cloud
    const connection = await amqp.connect(process.env.RABBITMQ_URL);
    const channel = await connection.createChannel();
    const queueName = "sendOtpQueue";

    await channel.assertQueue(queueName, { durable: true });

    console.log(
      "📬 Mail service started, waiting for messages in queue:",
      queueName
    );

    channel.consume(queueName, async (msg) => {
      if (!msg) return;

      try {
        const messageContent = msg.content.toString();
        const { to, subject, text } = JSON.parse(messageContent);

        console.log("Received message:", { to, subject, text });

        // Nodemailer transporter
        const transporter = nodemailer.createTransport({
          host: "smtp.gmail.com",
          port: 587,
          secure: false,
          auth: {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_PASS,
          },
        });

        // Send email
        await transporter.sendMail({
          from: `"ChatApp" <${process.env.EMAIL_USER}>`,
          to,
          subject,
          text,
        });

        console.log("✅ Email sent to", to);

        // Acknowledge message
        channel.ack(msg);
      } catch (err) {
        console.error("❌ Failed to process message:", err);
        // Discard bad message
        channel.nack(msg, false, false);
      }
    });

    // Optional: handle connection close
    connection.on("close", () => {
      console.error("❌ RabbitMQ connection closed!");
      process.exit(1);
    });

    connection.on("error", (err) => {
      console.error("❌ RabbitMQ connection error:", err);
    });
  } catch (error) {
    console.error("❌ Error in sendOtp consumer:", error.message);
  }
};
