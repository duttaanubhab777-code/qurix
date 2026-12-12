import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

let mongod = null;

/**
 * Starts an in-memory MongoDB instance and connects Mongoose to it.
 */
export const connectTestDb = async () => {
  if (!mongod) {
    mongod = await MongoMemoryServer.create();
  }
  const uri = mongod.getUri();
  if (mongoose.connection.readyState !== 1) {
    await mongoose.connect(uri, { dbName: "qurix_test" });
  }
  return uri;
};

/**
 * Clears all documents from all registered Mongoose collections.
 */
export const clearTestDb = async () => {
  const { collections } = mongoose.connection;
  await Promise.all(
    Object.values(collections).map((collection) => collection.deleteMany({}))
  );
};

/**
 * Disconnects Mongoose and stops the in-memory MongoDB instance.
 */
export const disconnectTestDb = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (mongod) {
    await mongod.stop();
    mongod = null;
  }
};
