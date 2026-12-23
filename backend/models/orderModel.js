import mongoose from 'mongoose'

const orderSchema = new mongoose.Schema({
    userId: {type: String, required: true},
    items: {type: Array, required: true},
    amount: {type: Number, required: true},
    address: {type: Object, required: true},
    status: {type: String, required: true, default: 'Order Placed'},
    paymentMethod: {type: String, required: true},
    payment: {type: Boolean, required: true, default: false},
    date: {type: Number, required: true},
    deliveryDate: {type: Number},
    returnDate: { type: Date},
    expectedDeliveryDate: { type: Date},
    returnOrderStatus: {type: String, default: 'Order Placed'},
    returnReason: {type: String},
    cancelReason: {type: String},
    couponCode: {type: String, default: ''},
    // Server-computed price breakdown (never trusted from the client)
    pricing: {type: Object},
    creditUsed: {type: Number, default: 0},
    razorpayOrderId: {type: String},
    razorpayPaymentId: {type: String}
})

orderSchema.index({ userId: 1, date: -1 })
orderSchema.index({ date: -1 })
orderSchema.index({ userId: 1, returnOrderStatus: 1 })
orderSchema.index({ razorpayOrderId: 1 }, { unique: true, sparse: true })

const orderModel = mongoose.models.order || mongoose.model('order', orderSchema)

export default orderModel