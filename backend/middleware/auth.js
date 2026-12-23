import jwt from 'jsonwebtoken'
import { getJwtSecret, getAdminCreds } from '../config/security.js'

// User auth. Admin tokens are also accepted here (the admin panel confirms
// returns/cancellations through /order/user-orders); they get req.isAdmin.
const authUser = async (req, res, next) => {
    const { token } = req.headers

    if (!token) {
        return res.status(401).json({ success: false, message: 'Not Authorized Login Again' })
    }

    try {
        const decoded = jwt.verify(token, getJwtSecret())
        if (decoded && decoded.role === 'admin') {
            const creds = getAdminCreds()
            if (!creds || decoded.email !== creds.email) throw new Error('Session expired')
            req.isAdmin = true
            req.userId = 'admin'
            return next()
        }
        if (!decoded || typeof decoded !== 'object' || !decoded.id) throw new Error('Invalid token')
        req.userId = String(decoded.id)
        // Legacy controllers read the id from the body; always overwrite it with the verified id.
        if (req.body && typeof req.body === 'object') req.body.userId = req.userId
        next()
    } catch (error) {
        return res.status(401).json({ success: false, message: 'Session expired. Please login again.' })
    }
}

export default authUser
