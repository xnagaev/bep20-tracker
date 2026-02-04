#!/bin/bash
# Setup cron job for BEP20 tracker
# Reads RUN_TIME from .env and creates appropriate cron entry

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

# Load .env file
if [ -f "$PROJECT_DIR/.env" ]; then
    export $(grep -v '^#' "$PROJECT_DIR/.env" | xargs)
fi

# Default to 23:59 Thai time if not set
RUN_TIME="${RUN_TIME:-23:59}"

# Parse hours and minutes
THAI_HOUR=$(echo "$RUN_TIME" | cut -d: -f1)
THAI_MINUTE=$(echo "$RUN_TIME" | cut -d: -f2)

# Convert Thai time (UTC+7) to UTC
# Thai hour - 7 = UTC hour (handle day rollover)
UTC_HOUR=$(( (THAI_HOUR - 7 + 24) % 24 ))

echo "Thai time: $THAI_HOUR:$THAI_MINUTE"
echo "UTC time:  $UTC_HOUR:$THAI_MINUTE"

# Get node path
NODE_PATH=$(which node)

# Generate cron line
CRON_LINE="$THAI_MINUTE $UTC_HOUR * * * cd $PROJECT_DIR && $NODE_PATH src/index.js >> $PROJECT_DIR/output/cron.log 2>&1"

echo ""
echo "Add this line to your crontab (run 'crontab -e'):"
echo ""
echo "$CRON_LINE"
echo ""
echo "Or run this command to add it automatically:"
echo "(crontab -l 2>/dev/null; echo \"$CRON_LINE\") | crontab -"
