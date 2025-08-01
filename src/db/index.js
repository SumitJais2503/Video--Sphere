
import mongoose from "mongoose";
import { DB_NAME } from "../constants.js";

const connectDB = async () => {
  try {
    console.log("Connecting to database:", DB_NAME); 
    const connectionInstance = await mongoose.connect(`${process.env.MONGODB_URI}${DB_NAME}`);
    console.log(`MongoDB connected !! DB: ${connectionInstance.connection.name}`);
  } catch (error) {
    console.error("MONGODB connection FAILED:", error);
    process.exit(1);
  }
};

export default connectDB;