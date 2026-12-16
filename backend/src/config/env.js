const dotenv = require('dotenv');
const path = require('path');

// Determine which env file to attempt to load
const envFile = process.env.NODE_ENV === 'test' ? '.env.test' : '.env';

// Load from backend directory first, then process.cwd() fallback
dotenv.config({ path: path.resolve(__dirname, '../../', envFile) });
dotenv.config({ path: path.resolve(process.cwd(), envFile) });
dotenv.config({ path: path.resolve(process.cwd(), 'backend', envFile) });

// In test mode, fallback to .env as well if .env.test does not exist or lacks variables
if (process.env.NODE_ENV === 'test') {
  dotenv.config({ path: path.resolve(__dirname, '../../.env') });
  dotenv.config({ path: path.resolve(process.cwd(), '.env') });
  dotenv.config({ path: path.resolve(process.cwd(), 'backend/.env') });
}

// In test environment, ensure safe defaults if not explicitly set
if (process.env.NODE_ENV === 'test') {
  if (!process.env.JWT_SECRET) {
    process.env.JWT_SECRET = 'test_secret_key_at_least_32_characters_long_for_security';
  }
  if (!process.env.PORT) {
    process.env.PORT = '4001';
  }
  if (!process.env.ADMIN_EMAIL) {
    process.env.ADMIN_EMAIL = 'admin@test.legalhub.local';
  }
  if (!process.env.ADMIN_PASSWORD) {
    process.env.ADMIN_PASSWORD = 'AdminTestPassword123!';
  }
}

const requiredEnvVars = [
  'DATABASE_URL',
  'JWT_SECRET',
  'ADMIN_EMAIL',
  'ADMIN_PASSWORD'
];

const errors = [];

for (const varName of requiredEnvVars) {
  if (!process.env[varName] || process.env[varName].trim() === '') {
    // If in test mode and TEST_DATABASE_URL is set, DATABASE_URL is satisfied
    if (varName === 'DATABASE_URL' && process.env.NODE_ENV === 'test' && process.env.TEST_DATABASE_URL) {
      continue;
    }
    errors.push(`Missing required environment variable: ${varName}`);
  }
}

if (process.env.JWT_SECRET && process.env.JWT_SECRET.length < 32) {
  errors.push('JWT_SECRET must be at least 32 characters long for security');
}

// In non-test environments, strictly reject placeholder / default keys
if (process.env.NODE_ENV !== 'test' && process.env.JWT_SECRET) {
  const placeholderPatterns = ['super_secret', 'placeholder', 'changeme', 'change_me', 'your_jwt_secret'];
  if (placeholderPatterns.some((pattern) => process.env.JWT_SECRET.toLowerCase().includes(pattern))) {
    errors.push('JWT_SECRET contains insecure placeholder text. Generate a secure key via: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"');
  }
}

if (errors.length > 0) {
  console.error('\n============================================================');
  console.error('❌ ENVIRONMENT VALIDATION FAILED:');
  errors.forEach(err => console.error(`   - ${err}`));
  console.error('\nPlease check your .env file against .env.example.');
  console.error('============================================================\n');
  process.exit(1);
}

const config = {
  env: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT, 10) || 4000,
  databaseUrl: (process.env.NODE_ENV === 'test' && process.env.TEST_DATABASE_URL)
    ? process.env.TEST_DATABASE_URL
    : process.env.DATABASE_URL,
  dbSsl: process.env.DB_SSL === 'true',
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '2h',
  frontendUrls: process.env.FRONTEND_URLS
    ? process.env.FRONTEND_URLS.split(',').map(url => url.trim().replace(/\/+$/, '')).filter(Boolean)
    : ['http://localhost:3000', 'http://localhost:5173'],
  adminEmail: (process.env.ADMIN_EMAIL || '').trim().toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD,
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || 'demo_cloud',
    apiKey: process.env.CLOUDINARY_API_KEY || 'demo_key',
    apiSecret: process.env.CLOUDINARY_API_SECRET || 'demo_secret'
  },
  mailProvider: process.env.MAIL_PROVIDER || (process.env.NODE_ENV === 'test' ? 'test' : 'console'),
  mailFrom: process.env.MAIL_FROM || 'LegalHub <onboarding@resend.dev>',
  resendApiKey: process.env.RESEND_API_KEY || '',
  requireEmailVerification: process.env.REQUIRE_EMAIL_VERIFICATION === 'true',
  aiServiceUrl: process.env.AI_SERVICE_URL || 'http://localhost:8000',
  aiServiceSharedSecret:
    process.env.AI_SERVICE_SHARED_SECRET ||
    (process.env.NODE_ENV === 'test' ? 'test_ai_shared_secret' : ''),
  aiRequestTimeoutMs: parseInt(process.env.AI_REQUEST_TIMEOUT_MS, 10) || 10000
};

module.exports = config;
