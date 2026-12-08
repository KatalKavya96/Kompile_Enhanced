import mongoose from "mongoose";

const connectDB = async () => {
  await mongoose.connect(process.env.MONGO_URL, {
    maxPoolSize: Number(process.env.MONGO_POOL_SIZE || 20),
    serverSelectionTimeoutMS: 10_000,
    // Production builds indexes with `npm run db:indexes`, not on every boot.
    autoIndex: process.env.NODE_ENV !== "production",
  });
  console.log("MongoDB connected");
};
export default connectDB;
