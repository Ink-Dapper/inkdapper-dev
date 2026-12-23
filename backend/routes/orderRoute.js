import express from 'express'
import { placeOrder, placeOrderStripe, placeOrderRazorpay, allOrders, userOrders, updateStatus, userDetails, clearCreditPoints, countReturnedOrders, verifyRazorpay, razorpayWebhook } from '../controllers/orderController.js'
import adminAuth from '../middleware/adminAuth.js'
import authUser from '../middleware/auth.js'
import { limits } from '../middleware/rateLimit.js'

const orderRouter = express.Router()

//Admin Features
orderRouter.post('/list', adminAuth, allOrders)
orderRouter.post('/status', adminAuth, updateStatus)

// Payment Features (amounts are always re-priced on the server)
orderRouter.post('/place', limits.order, authUser, placeOrder)
orderRouter.post('/stripe', authUser, placeOrderStripe)
orderRouter.post('/razorpay', limits.order, authUser, placeOrderRazorpay)

//verify payment
orderRouter.post('/verify-razorpay', limits.order, authUser, verifyRazorpay)

// Razorpay server-to-server webhook (raw body is attached in server.js)
orderRouter.post('/razorpay-webhook', razorpayWebhook)

//User Feature
orderRouter.post('/user-orders', authUser, userOrders)

//User Details
orderRouter.post('/user-details', authUser, userDetails)

// Reserve credit points for checkout
orderRouter.post('/credit-clear', authUser, clearCreditPoints);

// Route to count returned orders
orderRouter.get('/count-returned-orders', authUser, countReturnedOrders)

export default orderRouter
