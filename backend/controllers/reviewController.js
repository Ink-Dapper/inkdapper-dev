import { v2 as cloudinary } from "cloudinary";
import Review from "../models/reviewModel.js"
import { emitAutopilotEvent } from "../services/autopilot.js";

//function for  review products
let reviewCache = { at: 0, body: null, pending: null };

const postProductReview = async (req, res) => {
    try {
        const clip = (v, n) => String(v ?? '').trim().slice(0, n);
        const reviewDesc = clip(req.body.reviewDesc, 2000), usersName = clip(req.body.usersName, 60), reviewSub = clip(req.body.reviewSub, 150);
        const productId = String(req.body.productId ?? '');
        const rating = Number(req.body.rating);
        if (!/^[a-f0-9]{24}$/i.test(productId) || !Number.isInteger(rating) || rating < 1 || rating > 5 || !reviewDesc || !usersName || !reviewSub) {
            return res.status(400).json({ success: false, message: "Please fill in your name, a title, a rating and your review." });
        }
        const productReview = new Review({ reviewDesc, productId, rating, usersName, reviewSub });
        await productReview.save();
        reviewCache = { at: 0, body: null, pending: null };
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
        // All reviews are fetched on every product page: serve a pre-serialized copy (refreshed every 30 s or on a new review).
        if (!reviewCache.body || Date.now() - reviewCache.at > 30000) {
            if (!reviewCache.pending) reviewCache.pending = Review.find({}).lean().then((products) => {
                reviewCache = { at: Date.now(), body: JSON.stringify({ success: true, message: "Products Listed", products }), pending: null };
            }).catch((e) => { reviewCache.pending = null; throw e });
            await reviewCache.pending;
        }
        res.setHeader('Cache-Control', 'public, max-age=30');
        res.type('application/json').send(reviewCache.body)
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