import mongoose, { isValidObjectId } from "mongoose";
import { Video } from "../models/video.model.js";
import { Subscription } from "../models/subscription.model.js";
import { Like } from "../models/like.model.js";
import { Comment } from "../models/comment.model.js";
import { User } from "../models/user.model.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const getChannelStats = asyncHandler(async (req, res) => {
    const userId = req.user?._id;

    // Validate userId
    if (!userId || !isValidObjectId(userId)) {
        throw new ApiError(401, "Unauthorized request");
    }

    // Check if user exists
    const user = await User.findById(userId).select("_id");
    if (!user) {
        throw new ApiError(404, "User not found");
    }

    // Count total published videos
    const totalVideos = await Video.countDocuments({
        owner: new mongoose.Types.ObjectId(userId),
        isPublished: true,
    });

    // Count total subscribers directly
    const totalSubscribers = await Subscription.countDocuments({
        channel: new mongoose.Types.ObjectId(userId),
        subscriber: { $ne: null },
    });

    // Aggregate video-related stats (views, likes, comments)
    const stats = await Video.aggregate([
        {
            $match: {
                owner: new mongoose.Types.ObjectId(userId),
                isPublished: true,
            },
        },
        {
            $lookup: {
                from: "likes",
                let: { videoId: "$_id" },
                pipeline: [
                    {
                        $match: {
                            $expr: {
                                $and: [
                                    { $eq: ["$video", "$$videoId"] },
                                    { $eq: ["$comment", null] },
                                    { $eq: ["$tweet", null] },
                                    { $ne: ["$likedBy", null] },
                                ],
                            },
                        },
                    },
                    {
                        $lookup: {
                            from: "users",
                            localField: "likedBy",
                            foreignField: "_id",
                            as: "likedByDetails",
                        },
                    },
                    {
                        $match: {
                            likedByDetails: { $ne: [] },
                        },
                    },
                ],
                as: "likes",
            },
        },
        {
            $lookup: {
                from: "comments",
                let: { videoId: "$_id" },
                pipeline: [
                    {
                        $match: {
                            $expr: {
                                $and: [
                                    { $eq: ["$video", "$$videoId"] },
                                    { $ne: ["$owner", null] },
                                ],
                            },
                        },
                    },
                    {
                        $lookup: {
                            from: "users",
                            localField: "owner",
                            foreignField: "_id",
                            as: "ownerDetails",
                        },
                    },
                    {
                        $match: {
                            ownerDetails: { $ne: [] },
                        },
                    },
                ],
                as: "comments",
            },
        },
        {
            $group: {
                _id: null,
                totalVideos: { $sum: 1 },
                totalViews: { $sum: { $ifNull: ["$views", 0] } },
                totalLikes: { $sum: { $size: "$likes" } },
                totalComments: { $sum: { $size: "$comments" } },
            },
        },
        {
            $project: {
                _id: 0,
                totalVideos: 1,
                totalViews: 1,
                totalLikes: 1,
                totalComments: 1,
            },
        },
    ]);

    const result = stats.length > 0 ? {
        totalVideos: stats[0].totalVideos,
        totalViews: stats[0].totalViews,
        totalSubscribers,
        totalLikes: stats[0].totalLikes,
        totalComments: stats[0].totalComments,
    } : {
        totalVideos: 0,
        totalViews: 0,
        totalSubscribers,
        totalLikes: 0,
        totalComments: 0,
    };

    // Validate totalVideos consistency
    if (result.totalVideos !== totalVideos) {
        console.warn(
            `Total videos mismatch for user ${userId}: aggregate=${result.totalVideos}, countDocuments=${totalVideos}`
        );
        result.totalVideos = totalVideos; // Use countDocuments for accuracy
    }

    // Log for debugging
    console.log(`Channel stats fetched for user ${userId}: ${JSON.stringify(result)}`);

    return res.status(200).json(
        new ApiResponse(200, result, "Channel stats fetched successfully")
    );
});

const getChannelVideos = asyncHandler(async (req, res) => {
    const userId = req.user?._id;
    const { page = 1, limit = 10, sortBy = "createdAt", sortType = "desc" } = req.query;

    // Validate userId
    if (!userId || !isValidObjectId(userId)) {
        throw new ApiError(401, "Unauthorized request");
    }

    // Check if user exists
    const user = await User.findById(userId).select("_id");
    if (!user) {
        throw new ApiError(404, "User not found");
    }

    // Validate sortBy
    const validSortFields = ["createdAt", "views", "duration", "title"];
    if (!validSortFields.includes(sortBy)) {
        throw new ApiError(400, `Invalid sort field. Valid fields: ${validSortFields.join(", ")}`);
    }

    // Validate sortType
    if (!["asc", "desc"].includes(sortType)) {
        throw new ApiError(400, "Invalid sort type. Use 'asc' or 'desc'");
    }

    // Build sort object
    const sort = {};
    sort[sortBy] = sortType === "asc" ? 1 : -1;

    // Count total published videos
    const totalVideos = await Video.countDocuments({
        owner: new mongoose.Types.ObjectId(userId),
        isPublished: true,
    });

    // Aggregate videos with pagination
    const aggregate = Video.aggregate([
        {
            $match: {
                owner: new mongoose.Types.ObjectId(userId),
                isPublished: true,
            },
        },
        {
            $lookup: {
                from: "users",
                localField: "owner",
                foreignField: "_id",
                as: "ownerDetails",
                pipeline: [
                    {
                        $project: {
                            _id: 1,
                            username: 1,
                            fullName: 1,
                            avatar: 1,
                        },
                    },
                ],
            },
        },
        {
            $unwind: {
                path: "$ownerDetails",
                preserveNullAndEmptyArrays: true,
            },
        },
        {
            $lookup: {
                from: "likes",
                let: { videoId: "$_id" },
                pipeline: [
                    {
                        $match: {
                            $expr: {
                                $and: [
                                    { $eq: ["$video", "$$videoId"] },
                                    { $eq: ["$comment", null] },
                                    { $eq: ["$tweet", null] },
                                    { $ne: ["$likedBy", null] },
                                ],
                            },
                        },
                    },
                    {
                        $lookup: {
                            from: "users",
                            localField: "likedBy",
                            foreignField: "_id",
                            as: "likedByDetails",
                        },
                    },
                    {
                        $match: {
                            likedByDetails: { $ne: [] },
                        },
                    },
                ],
                as: "likes",
            },
        },
        {
            $lookup: {
                from: "comments",
                let: { videoId: "$_id" },
                pipeline: [
                    {
                        $match: {
                            $expr: {
                                $and: [
                                    { $eq: ["$video", "$$videoId"] },
                                    { $ne: ["$owner", null] },
                                ],
                            },
                        },
                    },
                    {
                        $lookup: {
                            from: "users",
                            localField: "owner",
                            foreignField: "_id",
                            as: "ownerDetails",
                        },
                    },
                    {
                        $match: {
                            ownerDetails: { $ne: [] },
                        },
                    },
                ],
                as: "comments",
            },
        },
        {
            $project: {
                _id: 1,
                title: 1,
                thumbnail: 1,
                videoFile: 1,
                duration: 1,
                views: { $ifNull: ["$views", 0] },
                createdAt: 1,
                updatedAt: 1,
                isPublished: 1,
                owner: {
                    _id: "$ownerDetails._id",
                    username: "$ownerDetails.username",
                    fullName: "$ownerDetails.fullName",
                    avatar: "$ownerDetails.avatar",
                },
                likeCount: { $size: "$likes" },
                commentCount: { $size: "$comments" },
            },
        },
        { $sort: sort },
    ]);

    // Use mongoose-aggregate-paginate-v2 for pagination
    const options = {
        page: parseInt(page, 10),
        limit: parseInt(limit, 10),
        customLabels: {
            totalDocs: "totalVideos",
            docs: "videos",
            totalPages: "totalPages",
            page: "page",
            limit: "limit",
        },
    };

    const result = await Video.aggregatePaginate(aggregate, options);

    // Validate totalVideos consistency
    if (result.totalVideos !== totalVideos) {
        console.warn(
            `Total videos mismatch for user ${userId}: aggregate=${result.totalVideos}, countDocuments=${totalVideos}`
        );
    }

    // Log for debugging
    console.log(
        `Channel videos fetched for user ${userId}: page=${result.page}, limit=${result.limit}, totalVideos=${totalVideos}, videosReturned=${result.videos.length}`
    );

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                videos: result.videos || [],
                totalVideos,
                page: result.page,
                totalPages: Math.ceil(totalVideos / result.limit),
                limit: result.limit,
            },
            "Channel videos fetched successfully"
        )
    );
});

export { getChannelStats, getChannelVideos };