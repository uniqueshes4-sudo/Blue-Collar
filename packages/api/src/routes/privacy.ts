import { Router } from 'express'
import { exportMyData, deleteMyAccount } from '../controllers/privacy.js'
import { authenticate } from '../middleware/auth.js'
import { strictAuthRateLimiter } from '../config/rateLimiter.js'

const router = Router()

// Rate-limited: 5 requests per 15-min window (same as auth strict limiter)
router.get('/export', authenticate, strictAuthRateLimiter, exportMyData)
router.delete('/account', authenticate, strictAuthRateLimiter, deleteMyAccount)

export default router
