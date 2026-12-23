import express from 'express'
import { loginUser, registerUser, adminLogin, profileUser, checkPhone, usersList, sendResetCode, resetPassword, updateProfile, saveAddress, getSavedAddresses, getReferralInfo } from '../controllers/userController.js'
import authUser from '../middleware/auth.js'
import upload from '../middleware/multer.js'
import adminAuth from '../middleware/adminAuth.js'
import { limits } from '../middleware/rateLimit.js'

const userRouter = express.Router()

userRouter.post('/register', limits.register, registerUser)
userRouter.post('/login', limits.login, limits.loginAccount, loginUser)
userRouter.post('/admin', limits.adminLogin, adminLogin)
userRouter.post('/check-phone', limits.checkPhone, checkPhone)
userRouter.post('/profile', authUser, profileUser)
userRouter.post('/users-list', adminAuth, usersList)
userRouter.post('/send-reset-code', limits.resetSend, limits.resetSendAccount, sendResetCode)
userRouter.post('/reset-password', limits.resetVerify, resetPassword)
userRouter.put('/update-profile', authUser, upload.single('avatar'), updateProfile)
userRouter.post('/save-address', authUser, saveAddress)
userRouter.post('/get-addresses', authUser, getSavedAddresses)
userRouter.post('/referral', authUser, getReferralInfo)

export default userRouter