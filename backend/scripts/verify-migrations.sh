#!/bin/bash

# ============================================
# BusOps SaaS - Migration Verification Script
# ============================================
# Verifies that all migrations have been applied correctly
#
# Usage: bash scripts/verify-migrations.sh

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Load environment variables
if [ -f ../.env ]; then
    source ../.env
else
    echo -e "${RED}❌ Error: .env file not found${NC}"
    exit 1
fi

echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}BusOps Migration Verification${NC}"
echo -e "${BLUE}========================================${NC}"
echo ""

# Run verification queries
PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -U $DB_USER -d $DB_NAME << 'EOF'

\set ON_ERROR_STOP on

-- Header
\echo ''
\echo '========================================='
\echo 'TABLE VERIFICATION'
\echo '========================================='
\echo ''

-- Check tables
SELECT
    CASE
        WHEN COUNT(*) = 12 THEN '✅ All 12 core tables exist'
        ELSE '❌ Missing tables (expected 12, found ' || COUNT(*) || ')'
    END as table_check
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_type = 'BASE TABLE'
  AND table_name IN (
    'operators', 'users', 'routes', 'trips', 'seats',
    'bookings', 'booking_seats', 'payments',
    'agents', 'agent_commissions'
  );

-- List all tables
\echo ''
\echo 'All Tables:'
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
ORDER BY table_name;

-- Header
\echo ''
\echo '========================================='
\echo 'MULTI-TENANCY VERIFICATION'
\echo '========================================='
\echo ''

-- Check operator_id columns
SELECT
    'operator_id columns' as check_name,
    STRING_AGG(table_name, ', ' ORDER BY table_name) as tables_with_column
FROM information_schema.columns
WHERE column_name = 'operator_id'
  AND table_schema = 'public';

-- Check foreign key constraints
SELECT
    'operator_id FKs' as check_name,
    COUNT(*) || ' foreign keys' as status
FROM information_schema.table_constraints
WHERE constraint_type = 'FOREIGN KEY'
  AND constraint_name LIKE '%operator%';

-- Header
\echo ''
\echo '========================================='
\echo 'ENUM TYPES VERIFICATION'
\echo '========================================='
\echo ''

-- Check enum types
SELECT
    typname as enum_name,
    STRING_AGG(enumlabel, ', ' ORDER BY enumsortorder) as values
FROM pg_type t
JOIN pg_enum e ON t.oid = e.enumtypid
WHERE typname IN ('user_role_type', 'payment_status', 'booking_status')
GROUP BY typname
ORDER BY typname;

-- Header
\echo ''
\echo '========================================='
\echo 'INDEXES VERIFICATION'
\echo '========================================='
\echo ''

-- Count indexes
SELECT
    'Total indexes' as metric,
    COUNT(*)::text as value
FROM pg_indexes
WHERE schemaname = 'public';

-- Multi-tenancy indexes
SELECT
    'Multi-tenancy indexes' as metric,
    COUNT(*)::text as value
FROM pg_indexes
WHERE schemaname = 'public'
  AND indexname LIKE '%operator%';

-- Header
\echo ''
\echo '========================================='
\echo 'TRIGGERS VERIFICATION'
\echo '========================================='
\echo ''

-- Check triggers
SELECT
    trigger_name,
    event_object_table as table_name,
    action_timing || ' ' || string_agg(event_manipulation, ', ') as trigger_event
FROM information_schema.triggers
WHERE trigger_schema = 'public'
GROUP BY trigger_name, event_object_table, action_timing
ORDER BY event_object_table, trigger_name;

-- Header
\echo ''
\echo '========================================='
\echo 'VIEWS VERIFICATION'
\echo '========================================='
\echo ''

-- Check views
SELECT
    table_name as view_name
FROM information_schema.views
WHERE table_schema = 'public'
ORDER BY table_name;

-- Header
\echo ''
\echo '========================================='
\echo 'DATA VERIFICATION'
\echo '========================================='
\echo ''

-- Count records in key tables
SELECT 'operators' as table_name, COUNT(*)::text as record_count FROM operators
UNION ALL
SELECT 'users', COUNT(*)::text FROM users
UNION ALL
SELECT 'routes', COUNT(*)::text FROM routes
UNION ALL
SELECT 'trips', COUNT(*)::text FROM trips
UNION ALL
SELECT 'seats', COUNT(*)::text FROM seats
UNION ALL
SELECT 'bookings', COUNT(*)::text FROM bookings
UNION ALL
SELECT 'booking_seats', COUNT(*)::text FROM booking_seats
UNION ALL
SELECT 'payments', COUNT(*)::text FROM payments
ORDER BY table_name;

-- Header
\echo ''
\echo '========================================='
\echo 'USER ROLES DISTRIBUTION'
\echo '========================================='
\echo ''

-- User roles
SELECT
    role_type::text,
    COUNT(*) as count,
    COUNT(*) FILTER (WHERE is_active = true) as active_count
FROM users
GROUP BY role_type
ORDER BY role_type;

-- Header
\echo ''
\echo '========================================='
\echo 'OPERATOR SUMMARY'
\echo '========================================='
\echo ''

-- Operator summary
SELECT
    id,
    company_name,
    subdomain,
    subscription_plan,
    subscription_status,
    is_active,
    is_verified
FROM operators
ORDER BY id;

-- Header
\echo ''
\echo '========================================='
\echo 'MULTI-TENANCY ISOLATION CHECK'
\echo '========================================='
\echo ''

-- Check if all records have operator_id
SELECT
    'routes with operator_id' as check,
    COUNT(*) || ' / ' || (SELECT COUNT(*) FROM routes) as status
FROM routes WHERE operator_id IS NOT NULL;

SELECT
    'trips with operator_id' as check,
    COUNT(*) || ' / ' || (SELECT COUNT(*) FROM trips) as status
FROM trips WHERE operator_id IS NOT NULL;

SELECT
    'seats with operator_id' as check,
    COUNT(*) || ' / ' || (SELECT COUNT(*) FROM seats) as status
FROM seats WHERE operator_id IS NOT NULL;

SELECT
    'bookings with operator_id' as check,
    COUNT(*) || ' / ' || (SELECT COUNT(*) FROM bookings) as status
FROM bookings WHERE operator_id IS NOT NULL;

-- Header
\echo ''
\echo '========================================='
\echo 'SEAT GENERATION CHECK'
\echo '========================================='
\echo ''

-- Check if trips have seats generated
SELECT
    t.id as trip_id,
    t.bus_number,
    t.total_seats,
    t.seats_generated,
    COUNT(s.id) as actual_seats
FROM trips t
LEFT JOIN seats s ON t.id = s.trip_id
GROUP BY t.id, t.bus_number, t.total_seats, t.seats_generated
ORDER BY t.id;

\echo ''
\echo '========================================='
\echo '✅ VERIFICATION COMPLETE'
\echo '========================================='
\echo ''

EOF

echo ""
echo -e "${GREEN}Verification complete!${NC}"
