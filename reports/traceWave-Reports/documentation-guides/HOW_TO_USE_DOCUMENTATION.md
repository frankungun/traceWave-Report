# How to Use the Documentation

## 📄 Files Created

1. **`CONFLUENCE_API_MONITORING.md`** - Complete Confluence page content
2. **`JIRA_TICKET_API_MONITORING.md`** - Complete Jira ticket content
3. **`HOW_TO_USE_DOCUMENTATION.md`** - This file (usage instructions)

---

## 📋 For Confluence

### Option 1: Direct Copy-Paste (Recommended)
1. Open Confluence
2. Create a new page
3. Click "Insert" → "Markup" (or use "/" command and search for "markup")
4. Copy the entire content from `CONFLUENCE_API_MONITORING.md`
5. Paste into the markup editor
6. Click "Insert" or "Save"
7. Confluence will render the markdown

### Option 2: Markdown Import
1. Open Confluence
2. Create a new page
3. Click the "..." menu → "Import Word Document or Markdown"
4. Upload `CONFLUENCE_API_MONITORING.md`
5. Review and publish

### Recommended Confluence Structure
```
QA Automation
└── API Monitoring & Performance Tracking System
    ├── Overview
    ├── Technical Architecture
    ├── Usage Guide
    ├── Report Features
    ├── AWS S3 Integration
    └── Troubleshooting
```

### Add Visual Elements
After importing, consider adding:
- Screenshots of the HTML report
- Diagrams of the architecture
- Code examples with syntax highlighting
- Tables for comparisons
- Info/Warning panels for important notes

---

## 🎫 For Jira

### Option 1: Create Epic (Recommended)
1. Go to your Jira project
2. Click "Create" → Select "Epic"
3. Copy sections from `JIRA_TICKET_API_MONITORING.md`:
   - **Epic Name**: "API Monitoring & Performance Tracking System"
   - **Summary**: Copy from Description/Summary section
   - **Description**: Copy entire Description section
   - **Labels**: Add all labels listed
   - **Story Points**: 13
4. Create the epic

### Option 2: Create Story
1. Go to your Jira project
2. Click "Create" → Select "Story"
3. Fill in fields from the ticket content
4. Add all acceptance criteria as checkboxes
5. Link to Confluence page

### Jira Field Mapping

| Jira Field | Source |
|------------|--------|
| **Summary** | Title section |
| **Description** | Description section (use Jira markdown) |
| **Acceptance Criteria** | Entire "Acceptance Criteria" section |
| **Story Points** | 13 points |
| **Labels** | api-monitoring, performance, automation, ci-cd, aws-s3, reporting |
| **Components** | QA Automation Framework, CI/CD Pipeline |
| **Priority** | High |

### Add Attachments
- Screenshots of reports
- Sample `api-logs.json` file
- Sample `history.json` file
- Architecture diagrams

### Create Sub-tasks
Copy from the "Sub-tasks" section in the Jira ticket:
- Each completed sub-task is marked with [x]
- Can be used as checklist or separate sub-task tickets

---

## 📊 Presentation Format

### For Stakeholder Demo

**Slide 1: Overview**
- Problem statement
- Solution overview
- Key benefits

**Slide 2: Features**
- Automatic monitoring
- JSON logging
- HTML reports
- S3 integration

**Slide 3: Report Demo**
- Show HTML report
- Highlight history table
- Show trend indicators
- Demo performance degradation

**Slide 4: CI/CD Integration**
- Show GitHub Actions workflow
- Show S3 bucket structure
- Show artifacts

**Slide 5: Impact**
- Before vs After comparison
- Team benefits
- Success metrics

**Slide 6: Next Steps**
- Rollout plan
- Future enhancements
- Q&A

---

## 🔗 Quick Links

### Internal Documentation
- Full Usage Guide: `EXAMPLE_API_MONITORING_USAGE.md`
- API Monitor Code: `src/util/navigations/apiMonitor.ts`
- Report Generator: `scripts/generate-api-report.js`

### Quick Commands
```bash
# Generate report
npm run api-report:generate

# View report
npm run api-report:open

# Check history
npm run api-report:history
```

### AWS S3
```bash
# View logs
aws s3 ls s3://automation-api-logs/financehub/stg/2025-11-03/

# Download report
aws s3 sync s3://automation-api-logs/reports/financehub/stg/latest/ ./report/
```

---

## 📧 Sample Announcement

### Slack Message Template

```
🎉 New Feature: API Monitoring & Performance Tracking System

We've implemented a comprehensive API monitoring system in our QA Automation Framework!

🔍 What's New:
• Automatic tracking of all API calls during tests
• Professional HTML reports with 5-day history
• Performance trend analysis with visual indicators
• AWS S3 integration for centralized storage
• Zero code changes needed in test files

📚 Documentation:
• Confluence: [Link to Confluence page]
• Jira: [Link to Jira ticket]
• Usage Guide: `EXAMPLE_API_MONITORING_USAGE.md`

🚀 Try It:
npm run api-report:generate
npm run api-report:open

---

## 🎓 Training Materials

### For New Team Members
1. Read Confluence page (30 min)
2. Review usage guide (15 min)
3. Run reports locally (15 min)
4. Attend demo session (30 min)


---

## 📞 Support

For questions or feedback:
- **Slack**: #qa-test-squad
- **Email**: automationtesting@traceWave.com
- **Jira**: Create ticket with label `https://traceWave.atlassian.net/browse/SQ-791`
- **Documentation**: See `https://traceWave.atlassian.net/wiki/spaces/SQ/pages/9338060801/API+Monitoring+Performance+Tracking+System`

---

**Created**: November 3, 2025  
**Last Updated**: November 3, 2025  
**Version**: 1.0.0

