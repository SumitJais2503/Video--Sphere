import mongoose, { isValidObjectId } from "mongoose";
import { Video } from "../models/video.model.js";
import { User } from "../models/user.model.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { uploadOnCloudinary } from "../utils/cloudinary.js";

const getAllVideos = asyncHandler(async (req, res) => {
    const { page = 1, limit = 10, query, sortBy = "createdAt", sortType = "desc", userId } = req.query;
    const filter = {};
    if (query) filter.title = { $regex: query, $options: "i" };
    if (userId && isValidObjectId(userId)) filter.owner = userId;

    const sort = {};
    sort[sortBy] = sortType === "asc" ? 1 : -1;

    const videos = await Video.find(filter)
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(Number(limit))
        .populate("owner", "username email");

    const total = await Video.countDocuments(filter);

    return res.json(new ApiResponse(200, { videos, total, page: Number(page), limit: Number(limit) }, "Videos fetched successfully"));
});

const publishAVideo = asyncHandler(async (req, res) => {
    const { title, description } = req.body;
    const owner = req.user?._id;

    if (!title || !description) {
        throw new ApiError(400, "Title and description are required");
    }

    if (!req.files || !req.files.videoFile || !req.files.thumbnail) {
        throw new ApiError(400, "Both Video file and Thumbnail are required");
    }

    const videoUpload = await uploadOnCloudinary(req.files.videoFile[0].path);
    if (!videoUpload?.url) {
        throw new ApiError(500, "Video upload failed");
    }

    const thumbnailUpload = await uploadOnCloudinary(req.files.thumbnail[0].path);
    if (!thumbnailUpload?.url) {
        throw new ApiError(500, "Thumbnail upload failed");
    }

    const duration = videoUpload?.duration || 0; // Cloudinary returns duration (if video)

    const video = await Video.create({
        title,
        description,
        videoFile: videoUpload.url,
        thumbnail: thumbnailUpload.url,
        duration,
        owner
    });

    return res.status(201).json(new ApiResponse(201, video, "Video published successfully"));
});

const getVideoById = asyncHandler(async (req, res) => {
    const { videoId } = req.params;
    if (!isValidObjectId(videoId)) throw new ApiError(400, "Invalid video ID");

    const video = await Video.findById(videoId).populate("owner", "username email");
    if (!video) throw new ApiError(404, "Video not found");

    return res.json(new ApiResponse(200, video, "Video fetched successfully"));
});

const updateVideo = asyncHandler(async (req, res) => {
    const { videoId } = req.params;
    const { title, description } = req.body;

    if (!isValidObjectId(videoId)) throw new ApiError(400, "Invalid video ID");

    const video = await Video.findById(videoId);
    if (!video) throw new ApiError(404, "Video not found");

    if (title) video.title = title;
    if (description) video.description = description;

    if (req.files && req.files.thumbnail) {
        const thumbnailUpload = await uploadOnCloudinary(req.files.thumbnail[0].path);
        if (thumbnailUpload?.url) video.thumbnail = thumbnailUpload.url;
    }

    await video.save();
    return res.json(new ApiResponse(200, video, "Video updated successfully"));
});

const deleteVideo = asyncHandler(async (req, res) => {
    const { videoId } = req.params;
    if (!isValidObjectId(videoId)) throw new ApiError(400, "Invalid video ID");

    const video = await Video.findByIdAndDelete(videoId);
    if (!video) throw new ApiError(404, "Video not found");

    return res.json(new ApiResponse(200, null, "Video deleted successfully"));
});

const togglePublishStatus = asyncHandler(async (req, res) => {
    const { videoId } = req.params;
    if (!isValidObjectId(videoId)) throw new ApiError(400, "Invalid video ID");

    const video = await Video.findById(videoId);
    if (!video) throw new ApiError(404, "Video not found");

    video.isPublished = !video.isPublished;
    await video.save();

    return res.json(new ApiResponse(200, video, `Video ${video.isPublished ? "published" : "unpublished"} successfully`));
});

export {
    getAllVideos,
    publishAVideo,
    getVideoById,
    updateVideo,
    deleteVideo,
    togglePublishStatus
};
