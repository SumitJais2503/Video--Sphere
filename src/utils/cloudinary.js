import { v2 as cloudinary } from "cloudinary";
import fs from "fs";
import path from "path";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const uploadOnCloudinary = async (localFilePath, resourceType = "auto") => {
  try {
    if (!localFilePath) {
      console.warn("No file path provided for Cloudinary upload");
      return null;
    }

    const normalizedPath = path.normalize(localFilePath);

    if (!fs.existsSync(normalizedPath)) {
      console.error("File not found for upload:", normalizedPath);
      return null;
    }

    const response = await cloudinary.uploader.upload(normalizedPath, {
      resource_type: resourceType,
    });

    console.log("File uploaded to Cloudinary:", response.url);

    if (fs.existsSync(normalizedPath)) {
      fs.unlinkSync(normalizedPath);
      console.log("Local file deleted:", normalizedPath);
    }

    return response;
  } catch (error) {
    console.error("Cloudinary upload failed:", error.message);

    const normalizedPath = path.normalize(localFilePath);
    if (fs.existsSync(normalizedPath)) {
      fs.unlinkSync(normalizedPath);
      console.log("Local file deleted after error:", normalizedPath);
    }

    return null;
  }
};

const deleteFromCloudinary = async (publicId) => {
  try {
    if (!publicId) {
      console.warn("No public ID provided for Cloudinary deletion");
      return null;
    }

    const result = await cloudinary.uploader.destroy(publicId);
    console.log("Deleted from Cloudinary:", publicId, result);

    return result;
  } catch (error) {
    console.error("Failed to delete from Cloudinary:", publicId, error.message);
    return null;
  }
};

export { uploadOnCloudinary, deleteFromCloudinary };
