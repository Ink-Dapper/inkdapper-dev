import mongoose from 'mongoose'

// A Razorpay checkout session. The server prices the bag and stores it here
// BEFORE the customer pays; after payment the order is created from this
// record (never from what the browser sends back), exactly once.
const checkoutSchema = new mongoose.Schema({
    razorpayOrderId: { type: String, required: true, unique: true },
    userId: { type: String, required: true },
    items: { type: Array, required: true },
    address: { type: Object, required: true },
    amount: { type: Number, required: true },        // rupees
    amountPaise: { type: Number, required: true },
    couponCode: { type: String, default: '' },
    creditUsed: { type: Number, default: 0 },
    creditRefunded: { type: Boolean, default: false },
    pricing: { type: Object },
    status: { type: String, enum: ['created', 'processing', 'paid'], default: 'created' },
    orderId: { type: String },
    paymentId: { type: String },
    createdAt: { type: Date, default: Date.now },
})

// Unpaid sessions are removed automatically after 7 days.
checkoutSchema.index({ createdAt: 1 }, { expireAfterSeconds: 7 * 24 * 3600, partialFilterExpression: { status: 'created' } })
checkoutSchema.index({ userId: 1, createdAt: -1 })

const checkoutModel = mongoose.models.checkout || mongoose.model('checkout', checkoutSchema)

export default checkoutModel
