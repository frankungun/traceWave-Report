# npm Publish Guide - tracewave-reports

## Why Publish to npm?

Current state:
```json
"tracewave-reports": "github:frankungun/traceWave-Report"
```

Standard state (after npm):
```json
"tracewave-reports": "^1.0.0"
```

### Advantages:
- ✅ Standard version control
- ✅ Faster installation
- ✅ Semantic versioning (^1.0.0, ~1.0.0)
- ✅ Searchable in npm registry
- ✅ More professional appearance

## Step 1: Create npm Account / Login

```bash
# If you don't have an npm account: https://www.npmjs.com/signup
# Login
npm login
```

## Step 2: Check if Package Name is Available

```bash
# Check if package name is available
npm view tracewave-reports

# If you get "404" error, the package name is available ✅
# If package info is returned, you need to choose a different name
```

## Step 3: Local Testing

```bash
# Navigate to the traceWave-Report directory
cd /path/to/traceWave-Report

# Package into .tgz file
npm pack

# This creates tracewave-reports-1.0.0.tgz
# Test in a sample project:
cd /path/to/test-project
npm install /path/to/traceWave-Report/tracewave-reports-1.0.0.tgz
```

## Step 4: Publish

```bash
# Navigate to the traceWave-Report directory
cd /path/to/traceWave-Report

# Publish
npm publish

# For first publish, public access may be required:
# npm publish --access public
```

## Step 5: Test

```bash
# Test in a new project
cd /path/to/test-project
npm install tracewave-reports

# Now you can use standard version number:
# "tracewave-reports": "^1.0.0"
```

## Version Updates

To publish a new version:

```bash
# Patch (1.0.0 → 1.0.1) - bug fix
npm version patch
npm publish

# Minor (1.0.0 → 1.1.0) - new feature
npm version minor
npm publish

# Major (1.0.0 → 2.0.0) - breaking change
npm version major
npm publish
```

## Usage in package.json

After publishing to npm, projects use it like this:

```json
{
  "dependencies": {
    "tracewave-reports": "^1.0.0"
  }
}
```

Installation:
```bash
npm install tracewave-reports
```

## Important Notes

1. **Package name cannot be changed after first publish**
2. **Increment version number before each publish**
3. **Keep README.md and documentation up to date**
4. **Increment major version for breaking changes**

## Troubleshooting

### "Package name already exists" error
- Choose a different package name (e.g., `@frankungun/tracewave-reports`)

### "You must verify your email" error
- Verify your email in your npm account

### "403 Forbidden" error
- Run npm login
- Make sure the package name belongs to you

---

**Ready!** You can publish your package to npm with the `npm publish` command! 🚀
