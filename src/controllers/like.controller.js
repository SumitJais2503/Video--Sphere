import mongoose, { isValidObjectId } from "mongoose";
import { Like } from "../models/like.model.js";
import { Video } from "../models/video.model.js";
import { Comment } from "../models/comment.model.js";
import { Tweet } from "../models/tweet.model.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const toggleVideoLike = asyncHandler(async (req, res) => {
    const { videoId } = req.params;
    const userId = req.user?._id;

    // Validate videoId
    if (!isValidObjectId(videoId)) {
        throw new ApiError(400, "Invalid video ID");
    }

    // Ensure user is authenticated
    if (!userId) {
        throw new ApiError(401, "Unauthorized request");
    }

    // Check if video exists and is published
    const video = await Video.findById(videoId);
    if (!video || !video.isPublished) {
        throw new ApiError(404, "Video not found or is not published");
    }

    // Check for existing like
    const existingLike = await Like.findOne({
        video: videoId,
        likedBy: userId,
    });

    if (existingLike) {
        // Remove like
        await Like.findByIdAndDelete(existingLike._id);
        return res.status(200).json(new ApiResponse(200, {}, "Video like removed successfully"));
    } else {
        // Add like
        const newLike = await Like.create({
            video: videoId,
            likedBy: userId,
        });
        return res.status(201).json(new ApiResponse(201, newLike, "Video liked successfully"));
    }
});

const toggleCommentLike = asyncHandler(async (req, res) => {
    const { commentId } = req.params;
    const userId = req.user?._id;

    // Validate commentId
    if (!isValidObjectId(commentId)) {
        throw new ApiError(400, "Invalid comment ID");
    }

    // Ensure user is authenticated
    if (!userId) {
        throw new ApiError(401, "Unauthorized request");
    }

    // Check if comment exists
    const comment = await Comment.findById(commentId);
    if (!comment) {
        throw new ApiError(404, "Comment not found");
    }

    // Check for existing like
    const existingLike = await Like.findOne({
        comment: commentId,
        likedBy: userId,
    });

    if (existingLike) {
        // Remove like
        await Like.findByIdAndDelete(existingLike._id);
        return res.status(200).json(new ApiResponse(200, {}, "Comment like removed successfully"));
    } else {
        // Add like
        const newLike = await Like.create({
            comment: commentId,
            likedBy: userId,
        });
        return res.status(201).json(new ApiResponse(201, newLike, "Comment liked successfully"));
    }
});

const toggleTweetLike = asyncHandler(async (req, res) => {
    const { tweetId } = req.params;
    const userId = req.user?._id;

    // Validate tweetId
    if (!isValidObjectId(tweetId)) {
        throw new ApiError(400, "Invalid tweet ID");
    }

    // Ensure user is authenticated
    if (!userId) {
        throw new ApiError(401, "Unauthorized request");
    }

    // Check if tweet exists
    const tweet = await Tweet.findById(tweetId);
    if (!tweet) {
        throw new ApiError(404, "Tweet not found");
    }

    // Check for existing like
    const existingLike = await Like.findOne({
        tweet: tweetId,
        likedBy: userId,
    });

    if (existingLike) {
        // Remove like
        await Like.findByIdAndDelete(existingLike._id);
        return res.status(200).json(new ApiResponse(200, {}, "Tweet like removed successfully"));
    } else {
        // Add like
        const newLike = await Like.create({
            tweet: tweetId,
            likedBy: userId,
        });
        return res.status(201).json(new ApiResponse(201, newLike, "Tweet liked successfully"));
    }
});

const getLikedVideos = asyncHandler(async (req, res) => {
    const userId = req.user?._id;
    const { page = 1, limit = 10 } = req.query;

    // Ensure user is authenticated
    if (!userId) {
        throw new ApiError(401, "Unauthorized request");
    }

    // Fetch liked videos with pagination
    const likedVideos = await Like.aggregate([
        {
            $match: {
                likedBy: new mongoose.Types.ObjectId(userId),
                video: { $ne: null }, // Ensure video field is not null
            },
        },
        {
            $lookup: {
                from: "videos",
                localField: "video",
                foreignField: "_id",
                as: "videoDetails",
            },
        },
        {
            $unwind: {
                path: "$videoDetails",
                preserveNullAndEmptyArrays: true,
            },
        },
        {
            $match: {
                "videoDetails.isPublished": true, // Only include published videos
            },
        },
        {
            $lookup: {
                from: "users",
                localField: "videoDetails.owner",
                foreignField: "_id",
                as: "ownerDetails",
            },
        },
        {
            $unwind: {
                path: "$ownerDetails",
                preserveNullAndEmptyArrays: true,
            },
        },
        {
            $project: {
                _id: 0,
                video: {
                    _id: "$videoDetails._id",
                    title: "$videoDetails.title",
                    thumbnail: "$videoDetails.thumbnail",
                    videoFile: "$videoDetails.videoFile",
                    duration: "$videoDetails.duration",
                    views: "$videoDetails.views",
                    createdAt: "$videoDetails.createdAt",
                    owner: {
                        _id: "$ownerDetails._id",
                        username: "$ownerDetails.username",
                        fullName: "$ownerDetails.fullName",
                        avatar: "$ownerDetails.avatar",
                    },
                },
            },
        },
        { $skip: (parseInt(page) - 1) * parseInt(limit) },
        { $limit: parseInt(limit) },
    ]);

    // Count total liked videos
    const totalLikedVideos = await Like.countDocuments({
        likedBy: userId,
        video: { $ne: null },
    });

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                likedVideos: likedVideos.length ? likedVideos : [],
                totalLikedVideos,
                page: parseInt(page),
                totalPages: Math.ceil(totalLikedVideos / parseInt(limit)),
            },
            "Liked videos fetched successfully"
        )
    );
});

export {
    toggleCommentLike,
    toggleTweetLike,
    toggleVideoLike,
    getLikedVideos
};