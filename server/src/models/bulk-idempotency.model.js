import mongoose from "mongoose";

const bulkIdempotencySchema = new mongoose.Schema(
  {
    cacheKey: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    payload: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 },
    },
  },
  { timestamps: true }
);

export const BulkIdempotency =
  mongoose.models.BulkIdempotency ||
  mongoose.model("BulkIdempotency", bulkIdempotencySchema);
