# ⚡ Report Configuration - Quick Start

## 🚀 Fastest Way to Configure

### Option 1: Web Interface with Auto-Update (NEW! ⭐)

```bash
npm run config:manager
```

1. Make your changes in the visual editor
2. Click **"📋 Copy Update Command"**
3. Paste in terminal and run
4. Done! ✅

✅ Visual editor  
✅ No manual file copying  
✅ One-click command generation

---

## 📝 Common Tasks

### Change Report Title

```bash
# Current value
node scripts/reportConfig.js get general.reportTitle

# Change it
node scripts/reportConfig.js set general.reportTitle "My Team Reports"

# Apply changes
npm run reports:all
npm run reports:open
```

### Increase History Retention

```bash
# UI Tests: Keep last 20 runs (default: 10)
node scripts/reportConfig.js set history.maxUIReportHistory 20

# API Tests: Keep last 10 runs (default: 5)
node scripts/reportConfig.js set history.maxAPIReportHistory 10

# Retention: Keep 60 days (default: 30)
node scripts/reportConfig.js set history.retentionDays 60
```

### View All Settings

```bash
npm run config
```

### Reset to Defaults

```bash
node scripts/reportConfig.js reset
```

---

## 🎨 Current Configuration

```json
{
  "reportTitle": "QA Automation Test Reports",
  "maxUIReportHistory": 15,
  "maxAPIReportHistory": 5,
  "retentionDays": 30
}
```

---

## 📊 After Making Changes

**Always regenerate reports:**

```bash
npm run reports:all
npm run reports:open
```

---

## 🔧 All Available Commands

```bash
# Configuration Manager (Web UI)
npm run config:manager

# View Config (CLI)
npm run config
npm run config get
npm run config get general.reportTitle

# Set Values
npm run config set general.reportTitle "New Title"
npm run config set history.maxUIReportHistory 20

# Reset
npm run config reset

# Generate Reports
npm run reports:all

# Open Reports
npm run reports:open
```

---

## 📁 File Location

**Main Config:** `report-config.json` (project root)

---

## 🆘 Need Help?

See full documentation: `REPORT_CONFIG_GUIDE.md`

