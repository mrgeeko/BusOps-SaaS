# BusOps Deployment Guide

Complete guide for deploying BusOps to production using Railway.app or other platforms.

---

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Deployment Options](#deployment-options)
3. [Railway Deployment (Recommended)](#railway-deployment-recommended)
4. [DigitalOcean App Platform](#digitalocean-app-platform)
5. [Environment Variables](#environment-variables)
6. [Database Setup](#database-setup)
7. [Post-Deployment Testing](#post-deployment-testing)
8. [Monitoring & Maintenance](#monitoring--maintenance)
9. [Troubleshooting](#troubleshooting)

---

## Prerequisites

Before deploying, ensure you have:

- [x] Git repository (GitHub/GitLab) with your code
- [x] SSL Commerz account (for payment processing)
- [x] SMS gateway account (SSL Wireless or BulkSMSBD)
- [x] Domain name (optional but recommended)
- [x] All code tested locally

---

## Deployment Options

### Option 1: Railway.app (Easiest - RECOMMENDED for getting started)

**Pros:**
- Free tier available (500 hours/month)
- Zero-configuration PostgreSQL
- Automatic HTTPS
- GitHub integration
- Perfect for beta testing

**Cons:**
- Free tier limitations
- Need upgrade for high traffic

**Cost:** $0 (Free tier) or $5/month (Hobby plan)

### Option 2: DigitalOcean App Platform (Best for production)

**Pros:**
- Simple deployment
- Managed PostgreSQL
- Good performance
- Automatic SSL
- Bangladesh-friendly pricing

**Cons:**
- No free tier
- Monthly costs

**Cost:** ~$20/month (App + Database)

### Option 3: Traditional VPS (Most control)

**Pros:**
- Full control
- Cost-effective at scale
- Custom configurations

**Cons:**
- Manual setup required
- Server management overhead

**Cost:** $5-10/month

---

## Railway Deployment (Recommended)

### Step 1: Create Railway Account

1. Go to https://railway.app
2. Click "Sign up" → "Login with GitHub"
3. Authorize Railway to access your GitHub account

### Step 2: Create New Project

1. Click "New Project" in Railway dashboard
2. Select "Deploy from GitHub repo"
3. Select your BusOps repository
4. Railway will automatically detect it's a Node.js app

### Step 3: Add PostgreSQL Database

1. In your project, click "New" → "Database"
2. Select "PostgreSQL"
3. Railway automatically provisions the database
4. Note: `DATABASE_URL` is automatically added to your environment variables

### Step 4: Configure Environment Variables

1. Click on your service
2. Go to "Variables" tab
3. Add the following variables:

```env
# Required Variables
NODE_ENV=production
JWT_SECRET=<generate-strong-random-secret>
SSLCOMMERZ_STORE_ID=<your-ssl-commerz-store-id>
SSLCOMMERZ_STORE_PASSWORD=<your-ssl-commerz-password>
SSLCOMMERZ_IS_LIVE=true
SMS_ENABLED=true
SMS_PROVIDER=sslwireless
SMS_API_KEY=<your-sms-api-key>
SMS_SENDER_ID=BusOps
ALLOWED_ORIGINS=https://your-app.railway.app
RATE_LIMIT_MAX=100
```

**Generate JWT Secret:**
```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

### Step 5: Update Callback URLs

After deployment, Railway gives you a URL like: `https://busops-production.up.railway.app`

Update these variables with your actual URL:

```env
FRONTEND_URL=https://busops-production.up.railway.app
PAYMENT_SUCCESS_URL=https://busops-production.up.railway.app/api/payment/success
PAYMENT_FAIL_URL=https://busops-production.up.railway.app/api/payment/fail
PAYMENT_CANCEL_URL=https://busops-production.up.railway.app/api/payment/cancel
PAYMENT_IPN_URL=https://busops-production.up.railway.app/api/payment/ipn
```

### Step 6: Deploy

1. Railway automatically deploys when you push to GitHub
2. Watch the build logs in Railway dashboard
3. Wait for deployment to complete (usually 2-3 minutes)

### Step 7: Run Database Migrations

**Option A: Using Railway CLI**

Install Railway CLI:
```bash
npm install -g @railway/cli
railway login
railway link
railway run npm run migrate:prod
```

**Option B: Manually via PostgreSQL client**

1. Get database credentials from Railway dashboard
2. Connect using psql or TablePlus
3. Run migration files manually:

```bash
psql $DATABASE_URL -f backend/migrations/001_initial_schema.sql
psql $DATABASE_URL -f backend/migrations/002_multi_tenancy.sql
# ... run all migration files in order
```

### Step 8: Verify Deployment

1. Visit your Railway URL
2. Check health endpoint: `https://your-app.railway.app/health`
3. Expected response:
```json
{
  "status": "healthy",
  "timestamp": "2025-10-16T...",
  "uptime": 123.45,
  "database": {
    "status": "connected",
    "responseTime": "5ms"
  },
  "environment": "production"
}
```

---

## DigitalOcean App Platform

### Step 1: Create DigitalOcean Account

1. Go to https://www.digitalocean.com
2. Sign up and verify your account
3. Add payment method

### Step 2: Create App

1. Click "Create" → "Apps"
2. Select "GitHub" as source
3. Authorize and select BusOps repository
4. Choose branch (usually `main` or `master`)

### Step 3: Configure Build Settings

- **Build Command:** `cd backend && npm install`
- **Run Command:** `node backend/server.js`
- **HTTP Port:** `5000` (or use `${PORT}`)

### Step 4: Add Managed Database

1. Click "Add Resource" → "Database"
2. Select "PostgreSQL"
3. Choose plan (Starter - $15/month)
4. DigitalOcean automatically sets `DATABASE_URL`

### Step 5: Add Environment Variables

Same as Railway (see Step 4 above)

### Step 6: Deploy

Click "Deploy" and wait for build to complete

---

## Environment Variables

### Critical Variables (MUST SET)

| Variable | Description | Example |
|----------|-------------|---------|
| `NODE_ENV` | Environment mode | `production` |
| `DATABASE_URL` | PostgreSQL connection string | Auto-provided by host |
| `JWT_SECRET` | Secret for JWT tokens | 64+ char random string |
| `SSLCOMMERZ_STORE_ID` | Payment gateway ID | `test123store` |
| `SSLCOMMERZ_STORE_PASSWORD` | Payment gateway password | `test123pass@ssl` |

### Important Variables (Recommended)

| Variable | Description | Default |
|----------|-------------|---------|
| `SSLCOMMERZ_IS_LIVE` | Use live payment gateway | `false` |
| `SMS_ENABLED` | Enable SMS notifications | `true` |
| `SMS_PROVIDER` | SMS gateway provider | `mock` |
| `ALLOWED_ORIGINS` | CORS allowed domains | `*` |
| `RATE_LIMIT_MAX` | Max requests per 15min | `100` |

### Optional Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | `5000` |
| `LOG_LEVEL` | Logging level | `info` |
| `SENTRY_DSN` | Error monitoring | - |

---

## Database Setup

### Automatic Migration (Recommended)

After deploying, run:

```bash
npm run migrate:prod
```

This will:
- Create all required tables
- Set up relationships
- Create admin user
- Seed initial data

### Manual Migration

If automatic migration fails, run SQL files manually:

```bash
# Connect to database
psql $DATABASE_URL

# Run migrations in order
\i backend/migrations/001_initial_schema.sql
\i backend/migrations/002_multi_tenancy.sql
\i backend/migrations/003_payment_integration.sql
\i backend/migrations/004_agent_system.sql
\i backend/migrations/007_create_admin_user.sql
```

### Verify Database Setup

```sql
-- Check tables
SELECT tablename FROM pg_tables WHERE schemaname = 'public';

-- Check record counts
SELECT
  (SELECT COUNT(*) FROM routes) as routes,
  (SELECT COUNT(*) FROM trips) as trips,
  (SELECT COUNT(*) FROM users) as users,
  (SELECT COUNT(*) FROM bus_operators) as operators;
```

Expected output: At least 1 operator and 1 admin user

---

## Post-Deployment Testing

### 1. Health Check

```bash
curl https://your-app.railway.app/health
```

Expected: `{"status":"healthy",...}`

### 2. API Endpoints

Test key endpoints:

```bash
# Test database connection
curl https://your-app.railway.app/api/test-db

# Test trip search
curl https://your-app.railway.app/api/trips/search?origin=Dhaka&destination=Chittagong

# Test user registration
curl -X POST https://your-app.railway.app/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"test@test.com","password":"test123","full_name":"Test User","phone":"+8801712345678"}'
```

### 3. Frontend Access

1. Visit `https://your-app.railway.app`
2. Verify homepage loads
3. Test trip search
4. Test user registration/login
5. Test booking flow
6. Test admin portal
7. Test agent portal

### 4. PWA Installation

1. Visit site on mobile device
2. Look for "Install" prompt
3. Verify offline functionality
4. Test push notifications

### 5. Payment Testing

**Sandbox Mode:**
- Use SSL Commerz test cards
- Verify payment success redirects
- Check booking confirmation

**Production Mode:**
- Test with real card (small amount)
- Verify actual payment processing
- Check transaction in SSL Commerz dashboard

---

## Monitoring & Maintenance

### Railway Monitoring

Railway provides built-in monitoring:

1. **Metrics Tab:** View CPU, memory, bandwidth usage
2. **Logs Tab:** Real-time application logs
3. **Deployments Tab:** Track deployment history

### Health Checks

Set up automated health checks:

**UptimeRobot (Free):**
1. Create account at https://uptimerobot.com
2. Add new monitor
3. URL: `https://your-app.railway.app/health`
4. Interval: 5 minutes
5. Get alerts via email/SMS if site goes down

### Log Monitoring

Application logs are saved to `backend/logs/`:

- `error.log` - Error messages only
- `combined.log` - All log messages

View logs in Railway:
```bash
railway logs
```

### Error Tracking (Optional)

Set up Sentry for error monitoring:

1. Create account at https://sentry.io
2. Create new project
3. Get DSN
4. Add to environment variables: `SENTRY_DSN=your-dsn-here`

### Database Backups

**Railway:**
- Automatic daily backups on paid plans
- Manual backup: Use pg_dump

**DigitalOcean:**
- Automatic daily backups included
- Retention: 7 days

**Manual Backup:**
```bash
pg_dump $DATABASE_URL > backup.sql
```

### Performance Monitoring

Monitor key metrics:

- **Response Time:** Should be < 500ms for API calls
- **Database Query Time:** Should be < 100ms
- **Error Rate:** Should be < 1%
- **Uptime:** Should be > 99.9%

---

## Troubleshooting

### Issue: App Won't Start

**Symptoms:** Deployment fails or crashes on start

**Solutions:**
1. Check Railway logs for errors
2. Verify all environment variables are set
3. Ensure DATABASE_URL is correct
4. Check Node.js version compatibility

```bash
# Check logs
railway logs

# Verify environment
railway run env
```

### Issue: Database Connection Failed

**Symptoms:** Health check shows "database: disconnected"

**Solutions:**
1. Verify DATABASE_URL is set correctly
2. Check database is running
3. Check database credentials
4. Verify network connectivity

```bash
# Test database connection
railway run psql $DATABASE_URL -c "SELECT 1"
```

### Issue: CORS Errors

**Symptoms:** Frontend can't connect to API

**Solutions:**
1. Add frontend URL to `ALLOWED_ORIGINS`
2. Include protocol (https://)
3. No trailing slash

```env
ALLOWED_ORIGINS=https://your-app.railway.app
```

### Issue: Payment Failing

**Symptoms:** SSL Commerz errors or payment not completing

**Solutions:**
1. Verify SSL Commerz credentials
2. Check `SSLCOMMERZ_IS_LIVE` setting
3. Verify callback URLs are correct
4. Check SSL Commerz dashboard for errors

### Issue: SMS Not Sending

**Symptoms:** No SMS notifications received

**Solutions:**
1. Check `SMS_ENABLED=true`
2. Verify SMS_PROVIDER is not "mock"
3. Check SMS gateway credentials
4. Verify phone number format (+8801XXXXXXXXX)

### Issue: High Memory Usage

**Symptoms:** App crashes or slow performance

**Solutions:**
1. Upgrade Railway plan
2. Optimize database queries
3. Add database indexes
4. Implement caching

### Issue: Rate Limiting Too Strict

**Symptoms:** Users getting "Too many requests" errors

**Solutions:**
1. Increase `RATE_LIMIT_MAX`
2. Adjust time window in server.js
3. Whitelist specific IPs if needed

---

## Custom Domain Setup (Optional)

### Railway

1. Go to Settings → Domains
2. Click "Add Custom Domain"
3. Enter your domain (e.g., `busops.com`)
4. Add CNAME record to your DNS:
   - **Name:** `@` or `www`
   - **Value:** Provided by Railway
5. Wait for SSL certificate (automatic)

### DigitalOcean

1. Go to Settings → Domains
2. Click "Add Domain"
3. Enter your domain
4. Add A record to your DNS:
   - **Name:** `@`
   - **Value:** Provided by DigitalOcean

---

## Scaling for Growth

### When to Scale

Monitor these metrics:

- **Response Time:** > 1 second consistently
- **Error Rate:** > 2%
- **Database Connections:** Near limit
- **Memory Usage:** > 80%

### Scaling Options

**Railway:**
1. Upgrade to Pro plan ($20/month)
2. Scale database to higher tier
3. Add Redis for caching

**DigitalOcean:**
1. Upgrade app tier
2. Scale database vertically
3. Add load balancer (for multiple instances)

---

## Production Checklist

Before going live, verify:

- [ ] All environment variables set correctly
- [ ] JWT_SECRET is strong and unique
- [ ] SSL Commerz in live mode
- [ ] SMS gateway configured
- [ ] Database migrations completed
- [ ] Admin user created
- [ ] Health endpoint responding
- [ ] All features tested
- [ ] Payment flow tested
- [ ] PWA installation working
- [ ] Custom domain configured (if applicable)
- [ ] SSL certificate active
- [ ] Monitoring set up
- [ ] Backup strategy in place
- [ ] Error tracking enabled
- [ ] Rate limiting configured
- [ ] CORS properly set
- [ ] Logs being captured

---

## Support & Resources

### Documentation

- Railway: https://docs.railway.app
- DigitalOcean: https://docs.digitalocean.com
- SSL Commerz: https://developer.sslcommerz.com
- PostgreSQL: https://www.postgresql.org/docs/

### Getting Help

If you encounter issues:

1. Check Railway/DigitalOcean logs
2. Review this troubleshooting guide
3. Check database connection
4. Verify environment variables
5. Test endpoints individually

### Cost Estimates

**Railway (Starter):**
- Free tier: $0/month (limited)
- Hobby: $5/month
- Pro: $20/month

**DigitalOcean:**
- Basic App: $5/month
- Database: $15/month
- **Total:** ~$20/month

**Additional Services:**
- Domain: ~$10-15/year
- SSL Commerz: Transaction fees
- SMS: ~৳0.25 per SMS

---

## Next Steps After Deployment

1. **Monitor for 24 hours**
   - Watch logs for errors
   - Check performance metrics
   - Verify all features working

2. **Beta Testing**
   - Invite test users
   - Collect feedback
   - Fix any issues

3. **Marketing Launch**
   - Social media announcement
   - Email existing users
   - Press release (if applicable)

4. **Ongoing Maintenance**
   - Weekly log reviews
   - Monthly security updates
   - Quarterly feature releases

---

**Deployed successfully? Congratulations! 🎉**

Your BusOps platform is now live and ready to serve customers across Bangladesh!
