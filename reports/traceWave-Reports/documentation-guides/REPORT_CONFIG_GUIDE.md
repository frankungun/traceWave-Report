# 📋 Report Configuration Guide

## Overview

The traceWave Test Reports now support centralized configuration management. All report settings can be customized through a single configuration file.

## Quick Start

### 1. Using the Web Interface (Recommended) 🌐

Open the configuration manager:

```bash
npm run config:manager
```

This opens a user-friendly web interface where you can:
- ✏️ Edit all settings visually
- 💾 Download updated configuration
- 🔄 Reset to defaults
- 📥 Export/Import configurations

**Note:** After making changes in the web interface, download the new `report-config.json` file and replace the existing one in your project root.

### 2. Using Command Line 💻

View current configuration:
```bash
npm run config
# or
node scripts/reportConfig.js get
```

Get specific value:
```bash
node scripts/reportConfig.js get general.reportTitle
node scripts/reportConfig.js get history.maxUIReportHistory
```

Set a value:
```bash
node scripts/reportConfig.js set general.reportTitle "My Custom Reports"
node scripts/reportConfig.js set history.maxUIReportHistory 20
```

Reset to defaults:
```bash
node scripts/reportConfig.js reset
```

### 3. Manual Editing ✏️

Edit `report-config.json` directly in your project root.

## Configuration Options

### 📋 General Settings

```json
{
  "general": {
    "reportTitle": "traceWave Test Reports",
    "organization": "traceWave",
    "timezone": "UTC"
  }
}
```

- **reportTitle**: Main title displayed in all reports
- **organization**: Your company/team name
- **timezone**: Timezone for timestamps (e.g., UTC, America/New_York, America/Chicago, Europe/London)

### 📅 History & Retention

```json
{
  "history": {
    "maxUIReportHistory": 10,
    "maxAPIReportHistory": 5,
    "retentionDays": 30
  }
}
```

- **maxUIReportHistory**: Number of UI test runs to keep (1-50)
- **maxAPIReportHistory**: Number of API test runs to keep (1-50)
- **retentionDays**: Delete data older than N days (1-365)

### 🎨 Display Settings

```json
{
  "display": {
    "dateFormat": "locale",
    "showTimestamps": true,
    "defaultTab": "overview"
  }
}
```

- **dateFormat**: How dates are displayed
  - `locale` - Browser's locale
  - `iso` - YYYY-MM-DD
  - `us` - MM/DD/YYYY
  - `eu` - DD/MM/YYYY
- **showTimestamps**: Show exact timestamps
- **defaultTab**: Which tab opens by default

### ⚡ Performance Limits

```json
{
  "limits": {
    "maxTestsPerPage": 1000,
    "maxAPIsPerTest": 500
  }
}
```

- **maxTestsPerPage**: Maximum tests to display (100-10000)
- **maxAPIsPerTest**: Maximum API calls per test (50-5000)

### 🎯 Feature Toggles

```json
{
  "features": {
    "enableCharts": true,
    "enableExport": true,
    "enableFilters": true,
    "showRetryDetails": true
  }
}
```

- **enableCharts**: Show trend charts and analytics
- **enableExport**: Allow exporting to CSV/Excel
- **enableFilters**: Show filter controls
- **showRetryDetails**: Display retry information for flaky tests

### 🎨 Branding & Colors

```json
{
  "branding": {
    "primaryColor": "#667eea",
    "secondaryColor": "#f59e0b",
    "logoUrl": ""
  }
}
```

- **primaryColor**: Main theme color (hex code)
- **secondaryColor**: Accent color (hex code)
- **logoUrl**: Optional custom logo URL

## Examples

### Change Report Title

```bash
# Command line
node scripts/reportConfig.js set general.reportTitle "QA Team Test Reports"

# Manual edit report-config.json
{
  "general": {
    "reportTitle": "QA Team Test Reports",
    ...
  }
}
```

### Increase History Retention

```bash
# Keep last 20 UI test runs
node scripts/reportConfig.js set history.maxUIReportHistory 20

# Keep last 10 API test runs
node scripts/reportConfig.js set history.maxAPIReportHistory 10

# Keep data for 60 days
node scripts/reportConfig.js set history.retentionDays 60
```

### Change Branding Colors

```bash
# Set primary color
node scripts/reportConfig.js set branding.primaryColor "#1e40af"

# Set secondary color
node scripts/reportConfig.js set branding.secondaryColor "#dc2626"
```

## Workflow

1. **Make Changes**: Use web interface, CLI, or edit JSON directly
2. **Generate Reports**: Run `npm run reports:all`
3. **View Reports**: Run `npm run reports:open`

Your settings will be automatically applied to all new reports!

## NPM Scripts

```bash
# Open configuration manager (web UI)
npm run config:manager

# View current config (CLI)
npm run config

# Get specific value
npm run config get general.reportTitle

# Set a value
npm run config set history.maxUIReportHistory 15

# Reset to defaults
npm run config reset
```

## Backup & Restore

### Backup Current Configuration

```bash
# Export with date
node scripts/reportConfig.js get > config-backup-2024-11-06.json
```

### Restore Configuration

Simply copy your backup file to `report-config.json`:
```bash
cp config-backup-2024-11-06.json report-config.json
```

## Troubleshooting

### Config Not Loading

1. Ensure `report-config.json` exists in project root
2. Check JSON syntax is valid
3. Run `npm run config` to verify

### Changes Not Appearing

1. Regenerate reports: `npm run reports:all`
2. Clear browser cache
3. Verify config file was saved

### Reset Not Working

```bash
node scripts/reportConfig.js reset
npm run reports:all
```

## Advanced Usage

### Environment-Specific Configs

Maintain multiple config files:
```
report-config.dev.json
report-config.staging.json
report-config.prod.json
```

Copy the appropriate one before generating reports:
```bash
cp report-config.prod.json report-config.json
npm run reports:all
```

### Version Control

Add to `.gitignore` if you want local configs:
```gitignore
report-config.json
```

Or commit it to share configs across team:
```bash
git add report-config.json
git commit -m "Update report configuration"
```

## Support

For issues or questions:
1. Check this guide
2. Verify `report-config.json` syntax
3. Run `npm run config` to debug

---

**Created**: November 2024  
**Version**: 1.0.0

