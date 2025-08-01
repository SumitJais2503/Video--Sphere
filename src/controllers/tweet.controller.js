import mongoose, { isValidObjectId } from "mongoose"
import {Tweet} from "../models/tweet.model.js"
import {User} from "../models/user.model.js"
import {ApiError} from "../utils/ApiError.js"
import {ApiResponse} from "../utils/ApiResponse.js"
import {asyncHandler} from "../utils/asyncHandler.js"

const createTweet = asyncHandler(async (req, res) => {
    const { content } = req.body;

    // Validate input
    if (!content || !content.trim()) {
        throw new ApiError(400, "Tweet content is required");
    }

    // Check content length (Twitter-like limit)
    if (content.trim().length > 280) {
        throw new ApiError(400, "Tweet cannot exceed 280 characters");
    }

    // Create tweet
    const tweet = await Tweet.create({
        content: content.trim(),
        owner: req.user._id
    });

    // Populate owner details for response
    const createdTweet = await Tweet.findById(tweet._id).populate("owner", "username fullName avatar");

    if (!createdTweet) {
        throw new ApiError(500, "Something went wrong while creating the tweet");
    }

    return res.status(201).json(
        new ApiResponse(201, createdTweet, "Tweet created successfully")
    );
});

const getUserTweets = asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const { page = 1, limit = 10 } = req.query;

    // Validate userId
    if (!isValidObjectId(userId)) {
        throw new ApiError(400, "Invalid user ID");
    }

    // Check if user exists
    const user = await User.findById(userId);
    if (!user) {
        throw new ApiError(404, "User not found");
    }

    // Calculate pagination
    const skip = (page - 1) * limit;

    // Get user tweets with pagination
    const tweets = await Tweet.find({ owner: userId })
        .sort({ createdAt: -1 }) // Latest tweets first
        .skip(skip)
        .limit(Number(limit))
        .populate("owner", "username fullName avatar");

    // Get total count for pagination info
    const totalTweets = await Tweet.countDocuments({ owner: userId });

    return res.status(200).json(
        new ApiResponse(200, {
            tweets,
            pagination: {
                currentPage: Number(page),
                totalPages: Math.ceil(totalTweets / limit),
                totalTweets,
                hasNextPage: skip + tweets.length < totalTweets,
                hasPreviousPage: page > 1
            }
        }, "User tweets fetched successfully")
    );
});

const updateTweet = asyncHandler(async (req, res) => {
    const { tweetId } = req.params;
    const { content } = req.body;

    // Validate tweetId
    if (!isValidObjectId(tweetId)) {
        throw new ApiError(400, "Invalid tweet ID");
    }

    // Validate content
    if (!content || !content.trim()) {
        throw new ApiError(400, "Tweet content is required");
    }

    if (content.trim().length > 280) {
        throw new ApiError(400, "Tweet cannot exceed 280 characters");
    }

    // Find tweet
    const tweet = await Tweet.findById(tweetId);
    if (!tweet) {
        throw new ApiError(404, "Tweet not found");
    }

    // Check authorization - only owner can update
    if (tweet.owner.toString() !== req.user._id.toString()) {
        throw new ApiError(403, "You are not authorized to update this tweet");
    }

    // Update tweet
    const updatedTweet = await Tweet.findByIdAndUpdate(
        tweetId,
        {
            $set: {
                content: content.trim()
            }
        },
        { new: true }
    ).populate("owner", "username fullName avatar");

    return res.status(200).json(
        new ApiResponse(200, updatedTweet, "Tweet updated successfully")
    );
});

const deleteTweet = asyncHandler(async (req, res) => {
    const { tweetId } = req.params;

    // Validate tweetId
    if (!isValidObjectId(tweetId)) {
        throw new ApiError(400, "Invalid tweet ID");
    }

    // Find tweet
    const tweet = await Tweet.findById(tweetId);
    if (!tweet) {
        throw new ApiError(404, "Tweet not found");
    }

    // Check authorization - only owner can delete
    if (tweet.owner.toString() !== req.user._id.toString()) {
        throw new ApiError(403, "You are not authorized to delete this tweet");
    }

    // Delete tweet
    await Tweet.findByIdAndDelete(tweetId);

    return res.status(200).json(
        new ApiResponse(200, {}, "Tweet deleted successfully")
    );
});

export {
    createTweet,
    getUserTweets,
    updateTweet,
    deleteTweet
};