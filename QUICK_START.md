# BusOps SaaS - Quick Start Migration

## 🚀 5-Minute Deployment

For experienced developers who need a quick deployment guide.

### Prerequisites
- PostgreSQL 12+ running
- .env file configured
- 500MB disk space for backups

### Step 1: Backup (1 minute)
```bash
cd backend
bash scripts/backup-database.sh
```

### Step 2: Deploy Migrations (2 minutes)
```bash
bash scripts/deploy-migrations.sh
```

### Step 3: Verify (1 minute)
```bash
bash scripts/verify-migrations.sh
```

### Step 4: Restart Server (1 minute)
```bash
# If using pm2:
pm2 restart busops-backend

# If running manually:
npm start
```

### Done! ✅

Your application now has:
- ✅ Multi-tenant architecture
- ✅ Operator isolation
- ✅ Unified role system (role_type)
- ✅ Multi-seat booking
- ✅ Auto seat generation
- ✅ 40+ optimized indexes

### Quick Test
```bash
# Test health endpoint
curl http://localhost:5000/health

# Expected: {"status":"healthy", ...}
```

### What Was Changed?

**Database:**
- 5 migrations deployed (009-013)
- 4 demo operators seeded
- operator_id added to all core tables
- booking_seats junction table created
- user_role_type enum created
- Automatic seat generation trigger added

**Backend Code:**
- `backend/middleware/tenant.js`: Uses only role_type
- `backend/server.js`: authenticateAdmin updated
- Multi-seat booking endpoint verified

### Rollback (if needed)
```bash
BACKUP_FILE="backups/busops_db_backup_YYYYMMDD_HHMMSS.sql"
PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -U $DB_USER -d $DB_NAME < $BACKUP_FILE
pm2 restart busops-backend
```

### Next Steps
1. Test operator signup: `POST /api/operators/signup`
2. Test multi-seat booking: `POST /api/bookings`
3. Verify operator isolation with different subdomains
4. Monitor `pm2 logs busops-backend` for errors

### Need Help?
See [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md) for detailed instructions.
