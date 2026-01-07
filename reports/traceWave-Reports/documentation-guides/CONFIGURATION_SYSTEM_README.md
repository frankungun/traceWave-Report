# ⚙️ Report Configuration System

## 🚀 Quick Start

### Fastest Way: CLI
```bash
# Change report title
node scripts/reportConfig.js set general.reportTitle "My Reports"

# Increase history retention
node scripts/reportConfig.js set history.maxUIReportHistory 20

# Generate reports
npm run reports:all

# Open reports
npm run reports:open
```

### Visual Way: Web Interface
```bash
# Open configuration manager
npm run config:manager

# 1. Make changes in the visual editor
# 2. Click "📋 Copy Update Command"
# 3. Paste in terminal and run
# 4. Done!
```

---

## 📋 Available Commands

```bash
# Configuration Manager (Web UI)
npm run config:manager

# View all configuration (CLI)
npm run config
node scripts/reportConfig.js get

# View specific value
node scripts/reportConfig.js get general.reportTitle

# Set value
node scripts/reportConfig.js set general.reportTitle "New Title"
node scripts/reportConfig.js set history.maxUIReportHistory 15

# Reset to defaults
node scripts/reportConfig.js reset

# Generate reports
npm run reports:all

# Open reports
npm run reports:open
```

---

## 🎯 Configuration Options

### General Settings
- **reportTitle**: Main title displayed in all reports
- **organization**: Your company/team name
- **timezone**: Timezone for timestamps (UTC, America/New_York, etc.)

### History & Retention
- **maxUIReportHistory**: Number of UI test runs to keep (default: 10)
- **maxAPIReportHistory**: Number of API test runs to keep (default: 5)
- **retentionDays**: Delete data older than N days (default: 30)

### Display Settings
- **dateFormat**: How dates are displayed (locale, iso, us, eu)
- **showTimestamps**: Show exact timestamps (true/false)
- **defaultTab**: Which tab opens by default (overview, tests, failed, analytics)

### Performance Limits
- **maxTestsPerPage**: Maximum tests to display (default: 1000)
- **maxAPIsPerTest**: Maximum API calls per test (default: 500)

### Feature Toggles
- **enableCharts**: Show trend charts (true/false)
- **enableExport**: Allow exporting to CSV/Excel (true/false)
- **enableFilters**: Show filter controls (true/false)
- **showRetryDetails**: Display retry information (true/false)

### Branding & Colors
- **primaryColor**: Main theme color (hex code)
- **secondaryColor**: Accent color (hex code)
- **logoUrl**: Optional custom logo URL

---

## 🌟 Features

### ✅ Configuration Manager (Web UI)
- Visual editor for all settings
- Real-time preview
- One-click command generation
- Browser storage persistence
- Copy commands with single click

### ✅ CLI Interface
- Fast command-line access
- Immediate file updates
- No manual copying required
- Script-friendly

### ✅ Dynamic Reports
- Report title changes automatically
- Configurable history retention
- Custom timezone support
- Flexible display options

---

## 📁 File Structure

```
qa-automation/
├── report-config.json              # Main configuration file
├── scripts/
│   └── reportConfig.js             # CLI management tool
├── reports/
│   └── config-manager/
│       └── index.html              # Web interface
├── REPORT_CONFIG_GUIDE.md          # Detailed documentation
├── CONFIG_QUICK_START.md           # Quick reference
└── CONFIG_MANAGER_USAGE.md         # Usage guide
```

---

## 💡 Examples

### Change Report Title
```bash
node scripts/reportConfig.js set general.reportTitle "QA Team Reports"
npm run reports:all
```

### Increase History Retention
```bash
node scripts/reportConfig.js set history.maxUIReportHistory 20
node scripts/reportConfig.js set history.maxAPIReportHistory 10
npm run reports:all
```

### Change Timezone
```bash
node scripts/reportConfig.js set general.timezone "America/Chicago"
npm run reports:all
```

### View Current Configuration
```bash
npm run config
```

---

## 🎓 Best Practices

1. **Use CLI for quick changes** - Faster and no file copying
2. **Use Web UI for bulk changes** - Visual and user-friendly
3. **Always regenerate reports** after config changes
4. **Backup your config** before major changes
5. **Use descriptive titles** for better organization

---

## 🔧 Troubleshooting

### Changes not appearing in reports?
```bash
# Regenerate reports after any config change
npm run reports:all
```

### Want to reset to defaults?
```bash
node scripts/reportConfig.js reset
npm run reports:all
```

### Configuration Manager shows old values?
- Click "📋 Load Current Config" button
- Or refresh browser (F5)

---

## 📚 Documentation

- **Detailed Guide**: [REPORT_CONFIG_GUIDE.md](REPORT_CONFIG_GUIDE.md)
- **Quick Start**: [CONFIG_QUICK_START.md](CONFIG_QUICK_START.md)
- **Usage Guide**: [CONFIG_MANAGER_USAGE.md](CONFIG_MANAGER_USAGE.md)

---

## 🎉 Summary

The configuration system provides two ways to manage your test reports:

1. **CLI** - Fast, scriptable, immediate updates
2. **Web UI** - Visual, user-friendly, one-click command generation

Both methods update the same `report-config.json` file and work seamlessly together.

---

**Version**: 1.0.0  
**Last Updated**: November 2024

