#!/bin/bash

# ============================================
# BusOps SaaS - Migration Deployment Script
# ============================================
# This script deploys critical migrations 009-013
# Run this script from the backend directory
#
# Usage: bash scripts/deploy-migrations.sh

set -e  # Exit on any error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Load environment variables
if [ -f ../.env ]; then
    source ../.env
else
    echo -e "${RED}❌ Error: .env file not found${NC}"
    exit 1
fi

# Database connection string
DB_CONN="postgresql://${DB_USER}:${DB_PASSWORD}@${DB_HOST}:${DB_PORT}/${DB_NAME}"

echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}BusOps SaaS - Migration Deployment${NC}"
echo -e "${BLUE}========================================${NC}"
echo ""

# Step 1: Backup database
echo -e "${YELLOW}📦 Step 1: Creating database backup...${NC}"
BACKUP_FILE="backups/busops_db_backup_$(date +%Y%m%d_%H%M%S).sql"
mkdir -p backups
PGPASSWORD=$DB_PASSWORD pg_dump -h $DB_HOST -U $DB_USER -d $DB_NAME > $BACKUP_FILE
echo -e "${GREEN}✅ Backup created: $BACKUP_FILE${NC}"
echo ""

# Step 2: Check current database state
echo -e "${YELLOW}🔍 Step 2: Checking current database state...${NC}"
PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -U $DB_USER -d $DB_NAME -c "\dt" | head -20
echo ""

# Step 3: Deploy migrations
echo -e "${YELLOW}🚀 Step 3: Deploying migrations...${NC}"
echo ""

MIGRATIONS=(
    "009_create_operators_table.sql"
    "010_add_multi_tenancy.sql"
    "011_fix_booking_seats_relationship.sql"
    "012_add_seat_generation_trigger.sql"
    "013_fix_user_roles_consistency.sql"
)

for migration in "${MIGRATIONS[@]}"; do
    echo -e "${BLUE}Deploying: $migration${NC}"
    PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -U $DB_USER -d $DB_NAME -f migrations/$migration

    if [ $? -eq 0 ]; then
        echo -e "${GREEN}✅ $migration deployed successfully${NC}"
    else
        echo -e "${RED}❌ Failed to deploy $migration${NC}"
        echo -e "${YELLOW}⚠️  Rolling back to backup: $BACKUP_FILE${NC}"
        PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -U $DB_USER -d $DB_NAME < $BACKUP_FILE
        exit 1
    fi
    echo ""
done

# Step 4: Verify deployment
echo -e "${YELLOW}✅ Step 4: Verifying deployment...${NC}"
PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -U $DB_USER -d $DB_NAME << EOF
-- Check if operators table exists
SELECT 'operators table' as check_name,
       CASE WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name='operators')
            THEN '✅ EXISTS'
            ELSE '❌ MISSING'
       END as status;

-- Check if operator_id columns added
SELECT 'operator_id in routes' as check_name,
       CASE WHEN EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='routes' AND column_name='operator_id')
            THEN '✅ EXISTS'
            ELSE '❌ MISSING'
       END as status;

-- Check if booking_seats table exists
SELECT 'booking_seats table' as check_name,
       CASE WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name='booking_seats')
            THEN '✅ EXISTS'
            ELSE '❌ MISSING'
       END as status;

-- Check if role_type column exists
SELECT 'role_type column' as check_name,
       CASE WHEN EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='users' AND column_name='role_type')
            THEN '✅ EXISTS'
            ELSE '❌ MISSING'
       END as status;

-- Check triggers
SELECT 'seat generation trigger' as check_name,
       CASE WHEN EXISTS (SELECT 1 FROM information_schema.triggers WHERE trigger_name='trigger_generate_seats_on_trip_insert')
            THEN '✅ EXISTS'
            ELSE '❌ MISSING'
       END as status;

-- Count operators
SELECT 'Total operators' as metric, COUNT(*)::text as value FROM operators;

-- Count users by role
SELECT 'Users by role' as metric, role_type::text || ': ' || COUNT(*)::text as value
FROM users
GROUP BY role_type;
EOF

echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}✅ Migration Deployment Complete!${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo -e "${YELLOW}📝 Next Steps:${NC}"
echo "1. Update backend code to use role_type instead of user_type/role"
echo "2. Integrate tenant middleware into all routes"
echo "3. Update queries to filter by operator_id"
echo "4. Test multi-seat booking functionality"
echo ""
echo -e "${BLUE}Backup Location: $BACKUP_FILE${NC}"
