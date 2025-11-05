#!/bin/bash

# ============================================
# BusOps SaaS - Database Backup Script
# ============================================
# Creates a backup of the PostgreSQL database
#
# Usage: bash scripts/backup-database.sh

set -e

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Load environment variables
if [ -f ../.env ]; then
    source ../.env
else
    echo "❌ Error: .env file not found"
    exit 1
fi

# Create backups directory
mkdir -p backups

# Generate backup filename with timestamp
BACKUP_FILE="backups/busops_db_backup_$(date +%Y%m%d_%H%M%S).sql"

echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}BusOps Database Backup${NC}"
echo -e "${BLUE}========================================${NC}"
echo ""
echo -e "${YELLOW}📦 Creating backup...${NC}"
echo "Database: $DB_NAME"
echo "Host: $DB_HOST"
echo "User: $DB_USER"
echo ""

# Create backup
PGPASSWORD=$DB_PASSWORD pg_dump \
    -h $DB_HOST \
    -U $DB_USER \
    -d $DB_NAME \
    --verbose \
    --clean \
    --if-exists \
    --no-owner \
    --no-acl \
    > $BACKUP_FILE

if [ $? -eq 0 ]; then
    BACKUP_SIZE=$(du -h $BACKUP_FILE | cut -f1)
    echo ""
    echo -e "${GREEN}✅ Backup created successfully!${NC}"
    echo ""
    echo "📁 Location: $BACKUP_FILE"
    echo "📊 Size: $BACKUP_SIZE"
    echo ""
    echo -e "${BLUE}To restore this backup, run:${NC}"
    echo "PGPASSWORD=\$DB_PASSWORD psql -h \$DB_HOST -U \$DB_USER -d \$DB_NAME < $BACKUP_FILE"
else
    echo -e "${RED}❌ Backup failed${NC}"
    exit 1
fi

# Keep only last 10 backups
echo -e "${YELLOW}🧹 Cleaning old backups (keeping last 10)...${NC}"
ls -t backups/busops_db_backup_*.sql | tail -n +11 | xargs -r rm
echo -e "${GREEN}✅ Cleanup complete${NC}"
