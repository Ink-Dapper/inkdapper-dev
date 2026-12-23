// Suppress punycode deprecation warning (coming from dependencies)
process.removeAllListeners('warning');
process.on('warning', (warning) => {
  if (warning.name === 'DeprecationWarning' && warning.message.includes('punycode')) {
    // Suppress punycode deprecation warnings from dependencies
    return;
  }
  // Show other warnings normally
  console.warn(warning.name, warning.message);
});

import express from 'express'
import cors from 'cors'
import 'dotenv/config'
import connectDB from './config/mongodb.js'
import { connectMinio } from './config/minio.js'
import userRouter from './routes/userRoute.js'
import productRouter from './routes/productRoute.js'
import cartRouter from './routes/cartRoute.js'
import orderRouter from './routes/orderRoute.js'
import wishlistRouter from './routes/wishlistRoute.js'
import reviewRouter from './routes/reviewRoute.js'
import couponRouter from './routes/couponRoute.js'
import newsLetterRoute from './routes/newsLetterRoute.js'
import emailRouter from './routes/emailRoute.js'
import highlightedProductRouter from './routes/highlightedProductRoute.js'
import notificationRouter from './routes/notificationRoute.js'
import chatRouter from './routes/chatRoute.js'
import storageRouter from './routes/storageRoute.js'
import performanceReportRouter from './routes/performanceReportRoute.js'
import aiRouter from './routes/aiRoute.js'
import bulkRouter from './routes/bulkRoute.js'
import sectionImageRouter from './routes/sectionImageRoute.js'
import seoRouter from './routes/seoRoute.js'
import path from 'path'
import { fileURLToPath } from 'url'
import adminAuth from './middleware/adminAuth.js'
import sanitize from './middleware/sanitize.js'
import { limits, aiDailyCap } from './middleware/rateLimit.js'
import { assertSecurityConfig } from './config/security.js'

// Refuse to start in production with missing / default secrets.
assertSecurityConfig()

// App config
const app = express()
app.disable('x-powered-by')
// Behind nginx on the same machine: trust its X-Forwarded-For so req.ip is the real client IP.
app.set('trust proxy', 'loopback')
const port = process.env.PORT || 4000
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

connectDB()
connectMinio().catch((err) => {
  console.error('MinIO startup error (server will continue):', err.message);
})

// Enhanced CORS configuration
const corsOptions = {
  origin: function (origin, callback) {
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);
    
    const allowedOrigins = [
      'https://www.inkdapper.com', 
      'https://inkdapper.com', 
      'https://admin.inkdapper.com',
      'http://localhost:4000', 
      'http://localhost:5173', 
      'http://localhost:5174',
      'http://localhost:3000',
      'http://127.0.0.1:5173',
      'http://127.0.0.1:5174',
      'http://127.0.0.1:3000',
      // Capacitor mobile app WebView origins (Android / iOS)
      'https://localhost',
      'capacitor://localhost',
      'ionic://localhost'
    ];
    
    // Check if origin is in allowed list or matches patterns
    const isAllowed = allowedOrigins.includes(origin) ||
                     /^https:\/\/.*\.inkdapper\.com$/.test(origin) ||
                     /^https:\/\/.*\.vercel\.app$/.test(origin) ||
                     /^https:\/\/.*\.netlify\.app$/.test(origin) ||
                     /^https:\/\/.*\.railway\.app$/.test(origin) ||
                     /^https:\/\/.*\.render\.com$/.test(origin);
    
    if (isAllowed) {
      callback(null, true);
    } else {
      console.log('CORS blocked origin:', origin);
      callback(new Error('Not allowed by CORS'));
    }
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'],
  allowedHeaders: [
    'Content-Type', 
    'Authorization', 
    'token', 
    'X-Requested-With', 
    'X-Device-Type',
    'Accept',
    'Origin',
    'Access-Control-Request-Method',
    'Access-Control-Request-Headers'
  ],
  exposedHeaders: ['Content-Length', 'X-Requested-With'],
  credentials: true,
  optionsSuccessStatus: 200,
  preflightContinue: false,
  maxAge: 86400 // 24 hours
}

// CORS must be first — before body parsers — so error responses also carry the header
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

// Razorpay webhook needs the exact raw bytes to verify its signature.
app.use('/api/order/razorpay-webhook', express.raw({ type: '*/*', limit: '1mb' }));

// Body parsers. JSON bodies are small (file uploads use multipart via multer),
// so a tight limit stops memory-exhaustion attacks.
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Strip MongoDB operators ($ne, $gt …) from all input.
app.use(sanitize);

// Flood protection for the whole API (per IP, generous for shared mobile IPs).
app.use('/api', limits.global);

// Stricter limits on sensitive / costly endpoints.
app.use('/api/ai/generate', limits.aiDesign, aiDailyCap);
app.use('/api/chat/ai', limits.aiChat);
app.use('/api/review/post', limits.review);
app.use('/api/bulk/enquiry', limits.form);
app.use('/api/newsletter/subscribe', limits.form);
app.use('/api/email', limits.email);
app.use('/api/coupon/validate', limits.coupon);
app.use('/api/performance-report/collect', limits.perf);

// Request logging — method + URL only, dev mode only (headers/body omitted for security)
if (process.env.NODE_ENV !== 'production') {
  app.use((req, res, next) => {
    console.log(`${new Date().toISOString()} - ${req.method} ${req.url}`);
    next();
  });
}

// Set correct MIME type for JSX files and other assets
app.use((req, res, next) => {
  if (req.url.endsWith('.jsx')) {
    res.type('application/javascript');
  } else if (req.url.endsWith('.js')) {
    res.type('application/javascript');
  } else if (req.url.endsWith('.css')) {
    res.type('text/css');
  } else if (req.url.endsWith('.html')) {
    res.type('text/html');
  }
  next();
});

// Add security headers
app.use((req, res, next) => {
  res.header('X-Content-Type-Options', 'nosniff');
  res.header('X-Frame-Options', 'DENY');
  res.header('X-XSS-Protection', '1; mode=block');
  res.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.header('Cross-Origin-Opener-Policy', 'same-origin');
  if (req.secure) res.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  // API responses carry personal data: never let shared caches store them.
  if (req.path.startsWith('/api/') && req.method !== 'GET') res.header('Cache-Control', 'no-store');
  next();
});

// Test endpoint to verify server is running
app.get('/api/test', (req, res) => {
  res.json({ 
    success: true, 
    message: 'Backend server is running!',
    timestamp: new Date().toISOString(),
    cors: 'CORS is properly configured',
    origin: req.headers.origin || 'No origin'
  });
});

// Admin test endpoint
app.get('/api/admin/test', adminAuth, (req, res) => {
  res.json({ 
    success: true, 
    message: 'Admin authentication is working!',
    userId: req.userId,
    timestamp: new Date().toISOString()
  });
});

// Newsletter test endpoint
app.get('/api/newsletter/test', (req, res) => {
  res.json({ 
    success: true, 
    message: 'Newsletter API is working!',
    timestamp: new Date().toISOString()
  });
});

// Serve static files only in production
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '../frontend/dist'), {
    index: false,
    setHeaders: (res, path) => {
      if (path.endsWith('.html')) {
        res.setHeader('Cache-Control', 'no-cache');
      } else if (path.endsWith('.js')) {
        res.setHeader('Content-Type', 'application/javascript');
      } else if (path.endsWith('.css')) {
        res.setHeader('Content-Type', 'text/css');
      }
    }
  }));
}

//api endpoints
app.use('/api/user', userRouter)
app.use('/api/product', productRouter)
app.use('/api/cart', cartRouter)
app.use('/api/order', orderRouter)
app.use('/api/wishlist', wishlistRouter)
app.use('/api/review', reviewRouter)
app.use('/api/coupon', couponRouter)
app.use('/api/newsletter', newsLetterRoute)
app.use('/api/email', emailRouter)
app.use('/api/highlighted-products', highlightedProductRouter)
app.use('/api/notifications', notificationRouter)
app.use('/api/chat', chatRouter)
app.use('/api/storage', storageRouter)
app.use('/api/performance-report', performanceReportRouter)
app.use('/api/ai', aiRouter)
app.use('/api/bulk', bulkRouter)
app.use('/api/section-images', sectionImageRouter)
app.use('/api/seo', seoRouter)

// Serve robots.txt
app.get('/robots.txt', (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/robots.txt'), {
      headers: {
        'Content-Type': 'text/plain',
        'Cache-Control': 'public, max-age=3600'
      }
    });
});

// Serve main sitemap
app.get('/sitemap.xml', (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/sitemap.xml'), {
      headers: {
        'Content-Type': 'application/xml',
        'Cache-Control': 'public, max-age=3600'
      }
    });
});

// Serve main pages sitemap
app.get('/sitemap-main.xml', (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/sitemap-main.xml'), {
      headers: {
        'Content-Type': 'application/xml',
        'Cache-Control': 'public, max-age=3600'
      }
    });
});

// Handle all other routes for SPA only in production
if (process.env.NODE_ENV === 'production') {
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/dist/index.html'), {
      headers: {
        'Cache-Control': 'no-cache'
      }
    });
  });
}

// Global error handler
app.use((err, req, res, next) => {
  console.error('Global error handler:', err);
  
  // Malformed / oversized JSON from the client
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ success: false, message: 'Request is too large.' });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Invalid request.' });
  }
  if (err.message === 'Only image files are allowed' || err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ success: false, message: err.code === 'LIMIT_FILE_SIZE' ? 'Image is too large (max 10 MB).' : 'Please upload a PNG, JPG or WebP image.' });
  }

  if (err.message === 'Not allowed by CORS') {
    return res.status(403).json({
      success: false,
      message: 'CORS policy violation',
      error: 'Origin not allowed',
      requestedOrigin: req.headers.origin
    });
  }
  
  res.status(500).json({
    success: false,
    message: 'Internal server error',
    error: process.env.NODE_ENV === 'development' ? err.message : 'Something went wrong'
  });
});

app.listen(port, '127.0.0.1', ()=> {
    console.log(`Server is running on port ${port}`)
    console.log(`CORS enabled for production domains`)
    console.log(`Allowed origins: https://www.inkdapper.com, https://admin.inkdapper.com`)
})
