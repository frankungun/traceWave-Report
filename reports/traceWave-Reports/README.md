# traceWave Test Reports - Documentation & Configuration

This directory contains all documentation, configuration tools, and resources for the traceWave test reporting system.

## 🌟 **NEW: Use in Any Test Framework!**

traceWave Reports now supports **Cypress, WebDriverIO, Jest, TestCafe**, and any other framework!

- 📖 **[Integration Guide](./documentation-guides/INTEGRATION_GUIDE.md)** - Complete guide for migrating to any framework
- ✅ **[Quick Migration Checklist](./documentation-guides/QUICK_MIGRATION_CHECKLIST.md)** - 30-minute setup guide
- 🎯 Works with **Playwright** (current), **Cypress**, **WDIO**, **Jest**, and more!

## 📁 Directory Structure

```
traceWave-Reports/
├── config-manager/                   # Configuration Manager Web UI
│   └── index.html                   # Visual configuration editor
├── CONFIGURATION_SYSTEM_README.md    # ⭐ Main configuration guide
├── REPORT_CONFIG_GUIDE.md            # Detailed configuration reference
├── CONFIG_QUICK_START.md             # Quick start guide
├── CONFIG_MANAGER_USAGE.md           # How to use Config Manager
├── README_UNIFIED_REPORT.md          # Unified report documentation
├── README_API_REPORT.md              # API report documentation
├── CHANGELOG_UNIFIED_REPORT.md       # Change log
└── README.md                         # This file
```

---

## 🚀 Quick Access

### Configuration Manager
```bash
npm run config:manager
```
Opens the visual configuration editor: `reports/traceWave-Reports/config-manager/index.html`

### CLI Configuration
```bash
npm run config                    # View all configuration
node scripts/reportConfig.js get  # Get specific values
node scripts/reportConfig.js set  # Set values
```

### Generate Reports
```bash
npm run reports:all               # Generate all reports
npm run ui-report:generate        # UI tests only
npm run api-report:generate       # API tests only
npm run unified-report:generate   # Unified report
```

### Open Reports
```bash
npm run reports:open              # Open unified report
npm run ui-report:open            # Open UI report
npm run api-report:open           # Open API report
```

---

## 📚 Documentation Files

### 🔧 Configuration System
- **[CONFIGURATION_SYSTEM_README.md](CONFIGURATION_SYSTEM_README.md)** ⭐ - Main guide for configuration system
- **[REPORT_CONFIG_GUIDE.md](REPORT_CONFIG_GUIDE.md)** - Detailed configuration options
- **[CONFIG_QUICK_START.md](CONFIG_QUICK_START.md)** - Quick reference
- **[CONFIG_MANAGER_USAGE.md](CONFIG_MANAGER_USAGE.md)** - Step-by-step usage guide

### 📊 Reports Documentation
- **[README_UNIFIED_REPORT.md](README_UNIFIED_REPORT.md)** - Unified report features
- **[README_API_REPORT.md](README_API_REPORT.md)** - API report documentation
- **[CHANGELOG_UNIFIED_REPORT.md](CHANGELOG_UNIFIED_REPORT.md)** - Version history

---

## 🎯 Quick Start Guide

### 1. Configure Your Reports

**Option A: Visual Editor (Recommended for multiple changes)**
```bash
npm run config:manager
```
1. Make changes in the form
2. Click "📋 Copy Update Command"
3. Paste in terminal and run

**Option B: CLI (Recommended for quick changes)**
```bash
# Change report title
node scripts/reportConfig.js set general.reportTitle "My Reports"

# Increase history retention
node scripts/reportConfig.js set history.maxUIReportHistory 20
```

### 2. Generate Reports
```bash
npm run reports:all
```

### 3. View Reports
```bash
npm run reports:open
```

---

## 📊 Report Structure

```
reports/
├── traceWave-Reports/          # Documentation & Configuration (you are here)
│   ├── config-manager/      # Configuration Manager Web UI
│   └── *.md                 # Documentation files
├── unified-report/          # Combined UI + API report
│   └── index.html
├── ui-test-report/          # UI test results
│   ├── index.html
│   └── history.json
└── api-logs-report/         # API logs analysis
    ├── index.html
    └── history.json
```

---

## 🔧 Configuration Options

All report settings are managed through `report-config.json` in the project root.

### Available Settings:
- **Report Title** - Customize report branding
- **History Retention** - Control how many test runs to keep
- **Timezone** - Display timestamps in your timezone
- **Display Options** - Date format, default tabs, etc.
- **Performance Limits** - Max tests/APIs to display
- **Feature Toggles** - Enable/disable charts, exports, filters
- **Branding** - Custom colors and logo

See [CONFIGURATION_SYSTEM_README.md](CONFIGURATION_SYSTEM_README.md) for details.

---

## 🆘 Need Help?

- **Quick Start**: [CONFIG_QUICK_START.md](CONFIG_QUICK_START.md)
- **Detailed Guide**: [REPORT_CONFIG_GUIDE.md](REPORT_CONFIG_GUIDE.md)
- **Usage Instructions**: [CONFIG_MANAGER_USAGE.md](CONFIG_MANAGER_USAGE.md)
- **Report Features**: [README_UNIFIED_REPORT.md](README_UNIFIED_REPORT.md)

---

**Version**: 1.0.0  
**Last Updated**: November 2024  
**Organization**: traceWave
