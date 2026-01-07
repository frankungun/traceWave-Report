# 🎯 Configuration Manager - Usage Guide

## ⚠️ IMPORTANT: Easiest Method

Configuration Manager web interface cannot automatically save your files due to security restrictions.

**🚀 RECOMMENDED: Use CLI - Much easier!**

```bash
# Change report title
node scripts/reportConfig.js set general.reportTitle "AB"

# Change organization
node scripts/reportConfig.js set general.organization "AB Company"

# Increase UI history
node scripts/reportConfig.js set history.maxUIReportHistory 20

# Generate reports
npm run reports:all

# Open reports
npm run reports:open
```

---

## 🌐 How to Use Configuration Manager (Web Interface)?

### Step by Step:

#### 1️⃣ Open Configuration Manager
```bash
npm run config:manager
```

#### 2️⃣ Load Your Current Config (Optional)

**Method A: Use "📋 Load Current Config" Button**
- In terminal: `node scripts/reportConfig.js get`
- Copy the JSON output
- In Configuration Manager, click "📋 Load Current Config" button
- Paste the JSON

**Method B: Start with default values**
- Directly fill in the form fields

#### 3️⃣ Make Changes
- Edit form fields
- Report Title: "AB"
- Organization: "AB Company"
- Max UI Report History: 20
- etc.

#### 4️⃣ Save
- Click "💾 Save Configuration" button
- File downloads to **Downloads** folder: `report-config.json`
- Also saved to browser storage (persists on next open)

#### 5️⃣ **MANUAL STEP** - Copy the File
```
Downloads/report-config.json 
    ↓ (copy)
C:/Users/fungun/Desktop/new_traceWave_Test/qa-automation/report-config.json
    ↓ (overwrite)
```

#### 6️⃣ Regenerate Reports
```bash
npm run reports:all
npm run reports:open
```

---

## ❌ Common Mistakes

### Error 1: "CORS" or "Failed to fetch"
**Solution:** ✅ Fixed! Now uses localStorage, no fetch required.

### Error 2: "Changes not showing in report"
**Cause:** You didn't copy the downloaded file to project directory or didn't regenerate reports.

**Solution:**
```bash
# 1. Copy file (Downloads → Project root)
# 2. Regenerate reports:
npm run reports:all
```

### Error 3: "Config Manager shows old values"
**Cause:** Browser localStorage has old values.

**Solution:**
- Use "📋 Load Current Config" button
- Or click "🔄 Reload Configuration" button
- Or refresh browser (F5)

---

## 💡 Which Method Should I Use?

| Situation | Recommended Method |
|-----------|-------------------|
| Single change | **CLI** - Very fast |
| Multiple changes | **CLI** or Web |
| Want to view values | **Web** or `npm run config` |
| Quick change | **CLI** - No file copying! |
| Prefer visual | **Web** but remember to copy file |

---

## 📋 CLI Commands (RECOMMENDED)

```bash
# View all settings
npm run config

# View specific value
node scripts/reportConfig.js get general.reportTitle

# Change value (SAVES IMMEDIATELY)
node scripts/reportConfig.js set general.reportTitle "AB"
node scripts/reportConfig.js set history.maxUIReportHistory 20
node scripts/reportConfig.js set general.timezone "America/Chicago"

# Reset
node scripts/reportConfig.js reset

# Apply changes
npm run reports:all
npm run reports:open
```

---

## ✅ Successful Workflow Example

### With CLI (Recommended):
```bash
# 1. Change
node scripts/reportConfig.js set general.reportTitle "AB"

# 2. Generate reports
npm run reports:all

# 3. Open
npm run reports:open

# ✅ Done!
```

### With Web:
```bash
# 1. Open
npm run config:manager

# 2. Load current config (optional)
#    "📋 Load Current Config" → Copy/paste from terminal

# 3. Change form fields

# 4. "💾 Save Configuration" → File downloads to Downloads

# 5. MANUAL: Copy Downloads/report-config.json → Project root

# 6. Generate reports
npm run reports:all

# 7. Open
npm run reports:open

# ✅ Done!
```

---

## 🎓 Summary

✅ **EASIEST:** Use CLI  
⚠️ **If using Web:** Must copy downloaded file  
🔄 **After every change:** `npm run reports:all`  

---

**For questions:** See `REPORT_CONFIG_GUIDE.md`
