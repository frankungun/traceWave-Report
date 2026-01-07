// Check API Report History
const fs = require('fs');
const path = require('path');

const HISTORY_FILE = path.join(__dirname, '..', 'reports', 'api-logs-report', 'history.json');

console.log('\n📚 API Report History Checker\n');
console.log('═'.repeat(50));

try {
    if (!fs.existsSync(HISTORY_FILE)) {
        console.log('❌ No history file found. Run the report at least once:');
        console.log('   npm run api-report:generate\n');
        process.exit(1);
    }

    const historyContent = fs.readFileSync(HISTORY_FILE, 'utf-8');
    const history = JSON.parse(historyContent);

    console.log(`\n✅ Total runs in history: ${history.length}\n`);

    if (history.length === 0) {
        console.log('📝 History is empty. Generate a report first.\n');
        process.exit(0);
    }

    // Show last 5 runs
    const recentRuns = history.slice(-5).reverse();
    
    console.log('🕐 Recent Test Runs:\n');
    
    recentRuns.forEach((run, index) => {
        const date = new Date(run.timestamp);
        const isLatest = index === 0;
        
        console.log(`${isLatest ? '🟢 [LATEST]' : '  '} ${date.toLocaleString()}`);
        console.log(`   Tests: ${run.stats.totalTests}`);
        console.log(`   APIs: ${run.stats.totalApis} (✅ ${run.stats.totalSuccessful} | ❌ ${run.stats.totalFailed})`);
        console.log(`   Avg Duration: ${run.stats.avgDuration.toFixed(0)}ms`);
        console.log('');
    });

    // Check 5-day limit
    const fiveDaysAgo = new Date();
    fiveDaysAgo.setDate(fiveDaysAgo.getDate() - 5);
    
    const oldRuns = history.filter(run => new Date(run.timestamp) < fiveDaysAgo);
    
    if (oldRuns.length > 0) {
        console.log(`⚠️  Warning: ${oldRuns.length} run(s) are older than 5 days (should be cleaned)\n`);
    } else {
        console.log('✅ All runs are within the last 5 days\n');
    }

    console.log('═'.repeat(50));
    console.log('\n💡 To view the report: npm run api-report:open\n');

} catch (error) {
    console.error('❌ Error reading history:', error.message);
    process.exit(1);
}

