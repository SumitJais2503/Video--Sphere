import mongoose, { isValidObjectId } from "mongoose";
import { User } from "../models/user.model.js";
import { Subscription } from "../models/subscription.model.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const toggleSubscription = asyncHandler(async (req, res) => {
    const { channelId } = req.params;
    const userId = req.user?._id;

    // Validate channelId
    if (!isValidObjectId(channelId)) {
        throw new ApiError(400, "Invalid channel ID");
    }

    // Verify user is authenticated
    if (!userId) {
        throw new ApiError(401, "Unauthorized request");
    }

    // Check if channel exists
    const channel = await User.findById(channelId);
    if (!channel) {
        throw new ApiError(404, "Channel not found");
    }

    // Prevent subscribing to own channel
    if (channelId.toString() === userId.toString()) {
        throw new ApiError(400, "Cannot subscribe to your own channel");
    }

    // Check if subscription exists
    const existingSubscription = await Subscription.findOne({
        subscriber: userId,
        channel: channelId,
    });

    if (existingSubscription) {
        // Unsubscribe
        await Subscription.findByIdAndDelete(existingSubscription._id);
        return res.status(200).json(new ApiResponse(200, {}, "Unsubscribed successfully"));
    } else {
        // Subscribe
        const newSubscription = await Subscription.create({
            subscriber: userId,
            channel: channelId,
        });
        return res.status(201).json(new ApiResponse(201, newSubscription, "Subscribed successfully"));
    }
});

const getUserChannelSubscribers = asyncHandler(async (req, res) => {
    const { channelId } = req.params;
    const { page = 1, limit = 10 } = req.query;

    // Validate channelId
    if (!isValidObjectId(channelId)) {
        throw new ApiError(400, "Invalid channel ID");
    }

    // Check if channel exists
    const channel = await User.findById(channelId);
    if (!channel) {
        throw new ApiError(404, "Channel not found");
    }

    // Verify user is authorized (optional: only channel owner can view subscribers)
    if (channelId.toString() !== req.user?._id.toString()) {
        throw new ApiError(403, "You are not authorized to view this channel's subscribers");
    }

    // Get subscribers with pagination
    const subscribers = await Subscription.aggregate([
        {
            $match: {
                channel: new mongoose.Types.ObjectId(channelId),
            },
        },
        {
            $lookup: {
                from: "users",
                localField: "subscriber",
                foreignField: "_id",
                as: "subscriberDetails",
            },
        },
        {
            $unwind: "$subscriberDetails",
        },
        {
            $project: {
                _id: 0,
                subscriber: {
                    _id: "$subscriberDetails._id",
                    username: "$subscriberDetails.username",
                    fullName: "$subscriberDetails.fullName",
                    avatar: "$subscriberDetails.avatar",
                },
            },
        },
        {
            $skip: (parseInt(page) - 1) * parseInt(limit),
        },
        {
            $limit: parseInt(limit),
        },
    ]);

    const totalSubscribers = await Subscription.countDocuments({ channel: channelId });

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                subscribers,
                totalSubscribers,
                page: parseInt(page),
                totalPages: Math.ceil(totalSubscribers / parseInt(limit)),
            },
            "Subscribers fetched successfully"
        )
    );
});

const getSubscribedChannels = asyncHandler(async (req, res) => {
    const { subscriberId } = req.params;
    const { page = 1, limit = 10 } = req.query;

    if (!isValidObjectId(subscriberId)) {
        throw new ApiError(400, "Invalid subscriber ID");
    }

    const user = await User.findById(subscriberId);
    if (!user) {
        throw new ApiError(404, "User not found");
    }

    if (subscriberId.toString() !== req.user?._id.toString()) {
        throw new ApiError(403, "You are not authorized to view this user's subscriptions");
    }

    const subscribedChannels = await Subscription.aggregate([
        {
            $match: {
                subscriber: new mongoose.Types.ObjectId(subscriberId),
            },
        },
        {
            $lookup: {
                from: "users",
                localField: "channel",
                foreignField: "_id",
                as: "channelDetails",
            },
        },
        {
            $unwind: {
                path: "$channelDetails",
                preserveNullAndEmptyArrays: true,
            },
        },
        {
            $lookup: {
                from: "videos",
                localField: "channelDetails._id",
                foreignField: "owner",
                as: "channelVideos",
                pipeline: [
                    { $match: { isPublished: true } },
                    { $sort: { createdAt: -1 } },
                    { $limit: 3 },
                    {
                        $project: {
                            _id: 1,
                            title: 1,
                            thumbnail: 1,
                            duration: 1,
                            videoFile: 1,
                        },
                    },
                ],
            },
        },
        {
            $project: {
                _id: 0,
                channel: {
                    _id: "$channelDetails._id",
                    username: "$channelDetails.username",
                    fullName: "$channelDetails.fullName",
                    avatar: "$channelDetails.avatar",
                    latestVideos: "$channelVideos",
                },
            },
        },
        { $skip: (parseInt(page) - 1) * parseInt(limit) },
        { $limit: parseInt(limit) },
    ]);

    const totalSubscriptions = await Subscription.countDocuments({ subscriber: subscriberId });

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                subscribedChannels: subscribedChannels.length ? subscribedChannels : [],
                totalSubscriptions,
                page: parseInt(page),
                totalPages: Math.ceil(totalSubscriptions / parseInt(limit)),
            },
            "Subscribed channels fetched successfully"
        )
    );
});

export { toggleSubscription, getUserChannelSubscribers, getSubscribedChannels };