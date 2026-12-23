import jwt from "jsonwebtoken";
import { getJwtSecret, getAdminCreds } from "../config/security.js";

// Admin tokens carry { role: 'admin', email } and expire. The old format put
// the admin email + password inside the token (readable by anyone who saw it),
// so those legacy tokens are no longer accepted: the admin simply logs in again.
const adminAuth = async (req, res, next) => {
    try {
        const { token } = req.headers
        if (!token) {
            return res.status(401).json({ success: false, message: "Not Authorized Login Again" })
        }
        const creds = getAdminCreds()
        const decoded = jwt.verify(token, getJwtSecret())
        if (!creds || !decoded || decoded.role !== 'admin' || decoded.email !== creds.email) {
            return res.status(401).json({ success: false, message: "Not Authorized Login Again" })
        }
        req.userId = 'admin';
        req.isAdmin = true;
        next()
    } catch (error) {
        res.status(401).json({ success: false, message: "Session expired. Please login again." })
    }
}

export default adminAuth
