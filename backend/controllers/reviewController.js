import { v2 as cloudinary } from "cloudinary";
import Review from "../models/reviewModel.js"
import { emitAutopilotEvent } from "../services/autopilot.js";

//function for  review products
const postProductReview = async (req, res) => {
    try {
        const { reviewDesc, productId, rating, usersName, reviewSub } = req.body;
        const productReview = new Review({ reviewDesc, productId, rating, usersName, reviewSub });
        console.log(usersName)
        await productReview.save();
        emitAutopilotEvent("review.posted", {
            reviewId: String(productReview._id),
            productId: String(productId),
            rating: Number(rating),
            usersName,
            reviewSub,
            reviewDesc: String(reviewDesc || "").slice(0, 1000),
        });
        res.json({ success: true, message: "Product Review Added" });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: error.message });
    }
}

//function for list products
const getProductReview = async (req,res) => {

    try {
        const products = await Review.find({});
        res.json({success:true,message:"Products Listed",products})
    } catch (error) {
        console.log(error)
        res.json({success:false,message:error.message})
    }
}

// Aggregate review stats (total count + average rating) across all products.
// Used by the homepage hero so it shows real numbers instead of a hardcoded value.
const getReviewStats = async (req, res) => {
    try {
        const result = await Review.aggregate([
            {
                $group: {
                    _id: null,
                    count: { $sum: 1 },
                    average: { $avg: "$rating" },
                },
            },
        ]);

        const stats = result[0] || { count: 0, average: 0 };
        res.json({
            success: true,
            count: stats.count,
            average: stats.count ? Number(stats.average.toFixed(1)) : 0,
        });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: error.message, count: 0, average: 0 });
    }
}

export { postProductReview, getProductReview, getReviewStats }