import mongoose from "mongoose";
import { env } from "./env.js";
import { logger } from "./logger.js";

export const connectDatabase = async () => {
    mongoose.set("strictQuery", true);

    mongoose.connection.on("connected", () => {
        logger.info("MongoDB connected successfully");
    });

    mongoose.connection.on("error", err => {
        logger.error({ err }, "MongoDB connection error");
    });

    mongoose.connection.on("disconnected", () => {
        logger.warn("MongoDB disconnected");
    });

    await mongoose.connect(env.MONGODB_URI, {
        autoIndex: env.NODE_ENV !== "production"
    });
};

export const disconnectDatabase = async () => {
    await mongoose.connection.close();
    logger.info("MongoDB connection closed gracefully");
};
