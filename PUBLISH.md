# Publishing traceWave Reports to npm

## Pre-Publish Checklist

- [x] All "gWorks" references changed to "traceWave"
- [x] Folder renamed: `gWorks-Reports` → `traceWave-Reports`
- [x] package.json created with correct name: `tracewave-reports`
- [x] All scripts updated with traceWave branding
- [x] README.md updated for npm installation
- [x] .npmignore created
- [x] postinstall.js created for automatic setup

## Publishing Steps

### 1. Test Locally

```bash
# In the unified report directory
npm pack
# This creates tracewave-reports-1.0.0.tgz

# Test in a sample project
cd /path/to/test-project
npm install /path/to/tracewave-reports-1.0.0.tgz
npm run config
```

### 2. Publish to npm

```bash
# Login to npm (if not already)
npm login

# Publish
npm publish

# For scoped packages (if needed):
# npm publish --access public
```

### 3. Verify Installation

After publishing, test installation:

```bash
# In a new project
npm install tracewave-reports
npm run config
```

## Package Information

- **Name**: `tracewave-reports`
- **Version**: `1.0.0`
- **License**: MIT
- **Node Version**: >=14.0.0
- **No Dependencies**: Pure Node.js

## Files Included in Package

- `scripts/` - All report generation scripts
- `reports/traceWave-Reports/` - Documentation and config manager
- `report-config.json` - Default configuration
- `README.md` - Main documentation
- `INSTALLATION.md` - Installation guide

## Post-Publish

1. Update repository URL in package.json (if applicable)
2. Create GitHub release (if using GitHub)
3. Update documentation with npm install instructions
4. Announce on relevant channels

## Version Updates

When updating:

```bash
# Update version
npm version patch  # 1.0.0 → 1.0.1
npm version minor  # 1.0.0 → 1.1.0
npm version major  # 1.0.0 → 2.0.0

# Publish
npm publish
```

---

**Ready to publish!** 🚀

