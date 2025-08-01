import mongoose, { isValidObjectId } from "mongoose";
import { Comment } from "../models/comment.model.js";
import { Video } from "../models/video.model.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const getVideoComments = asyncHandler(async (req, res) => {
    const { videoId } = req.params;
    const { page = 1, limit = 10 } = req.query;

    // Validate videoId
    if (!isValidObjectId(videoId)) {
        throw new ApiError(400, "Invalid video ID");
    }

    // Check if video exists and is published
    const video = await Video.findById(videoId);
    if (!video || !video.isPublished) {
        throw new ApiError(404, "Video not found or is not published");
    }

    // Aggregate comments with pagination using mongoose-aggregate-paginate-v2
    const aggregate = Comment.aggregate([
        {
            $match: {
                video: new mongoose.Types.ObjectId(videoId),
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
            $unwind: "$ownerDetails",
        },
        {
            $project: {
                _id: 1,
                content: 1,
                createdAt: 1,
                updatedAt: 1,
                owner: {
                    _id: "$ownerDetails._id",
                    username: "$ownerDetails.username",
                    fullName: "$ownerDetails.fullName",
                    avatar: "$ownerDetails.avatar",
                },
            },
        },
        {
            $sort: { createdAt: -1 }, // Newest comments first
        },
    ]);

    // Use mongoose-aggregate-paginate-v2 for pagination
    const options = {
        page: parseInt(page),
        limit: parseInt(limit),
        customLabels: {
            totalDocs: "totalComments",
            docs: "comments",
            totalPages: "totalPages",
            page: "page",
            limit: "limit",
        },
    };

    const result = await Comment.aggregatePaginate(aggregate, options);

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                comments: result.comments || [],
                totalComments: result.totalComments || 0,
                page: result.page,
                totalPages: result.totalPages,
                limit: result.limit,
            },
            "Comments fetched successfully"
        )
    );
});

const addComment = asyncHandler(async (req, res) => {
    const { videoId } = req.params;
    const { content } = req.body;
    const userId = req.user?._id;

    // Validate videoId
    if (!isValidObjectId(videoId)) {
        throw new ApiError(400, "Invalid video ID");
    }

    // Validate content
    if (!content || typeof content !== "string" || content.trim().length === 0) {
        throw new ApiError(400, "Comment content is required");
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

    // Create comment
    const comment = await Comment.create({
        content: content.trim(),
        video: videoId,
        owner: userId,
    });

    return res.status(201).json(
        new ApiResponse(201, comment, "Comment added successfully")
    );
});

const updateComment = asyncHandler(async (req, res) => {
    const { commentId } = req.params;
    const { content } = req.body;
    const userId = req.user?._id;

    // Validate commentId
    if (!isValidObjectId(commentId)) {
        throw new ApiError(400, "Invalid comment ID");
    }

    // Validate content
    if (!content || typeof content !== "string" || content.trim().length === 0) {
        throw new ApiError(400, "Comment content is required");
    }

    // Ensure user is authenticated
    if (!userId) {
        throw new ApiError(401, "Unauthorized request");
    }

    // Find comment
    const comment = await Comment.findById(commentId);
    if (!comment) {
        throw new ApiError(404, "Comment not found");
    }

    // Check ownership
    if (comment.owner.toString() !== userId.toString()) {
        throw new ApiError(403, "You are not authorized to update this comment");
    }

    // Update comment
    comment.content = content.trim();
    await comment.save();

    return res.status(200).json(
        new ApiResponse(200, comment, "Comment updated successfully")
    );
});

const deleteComment = asyncHandler(async (req, res) => {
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

    // Find comment
    const comment = await Comment.findById(commentId);
    if (!comment) {
        throw new ApiError(404, "Comment not found");
    }

    // Check ownership
    if (comment.owner.toString() !== userId.toString()) {
        throw new ApiError(403, "You are not authorized to delete this comment");
    }

    // Delete comment
    await Comment.findByIdAndDelete(commentId);

    return res.status(200).json(
        new ApiResponse(200, {}, "Comment deleted successfully")
    );
});

export {
    getVideoComments,
    addComment,
    updateComment,
    deleteComment
};