/**
 * 🔍 DUAL WATCHDOG - Trading Bot + Bitcoin Solver Monitor
 * 
 * Monitors both systems and auto-restarts if they stop:
 * - Ultra-Scalp Trading Bot
 * - Bitcoin Puzzle Solver (51 workers)
 * 
 * Run: node watchdog.js
 */

const { exec, spawn } = require('child_process');
const path = require('path');

const CHEESE_TRADING = 'c:\\Users\\Robert Terre\\Documents\\Cheese Trading';
const BTC_WALLET = 'c:\\Users\\Robert Terre\\Documents\\BTC Wallet';

let botRunning = false;
let solverRunning = false;
let checkCount = 0;

function log(msg) {
    const time = new Date().toLocaleTimeString();
    console.log(`[${time}] ${msg}`);
}

function checkProcesses() {
    return new Promise((resolve) => {
        exec('tasklist /FI "IMAGENAME eq node.exe" /FI "IMAGENAME eq python.exe" /FO CSV', (err, stdout) => {
            const nodeCount = (stdout.match(/node\.exe/g) || []).length;
            const pythonCount = (stdout.match(/python\.exe/g) || []).length;
            resolve({ nodeCount, pythonCount });
        });
    });
}

async function restartBot() {
    log('🔄 Restarting Ultra-Scalp Bot...');
    const bot = spawn('node', ['ultra-scalp-bot.js'], {
        cwd: CHEESE_TRADING,
        detached: true,
        stdio: 'ignore'
    });
    bot.unref();
    log('✅ Ultra-Scalp Bot restarted');
}

async function restartSolver() {
    log('🔄 Restarting Bitcoin Solver (45 workers)...');
    const solver = spawn('python', ['ultimate_solver.py'], {
        cwd: BTC_WALLET,
        detached: true,
        stdio: 'ignore'
    });
    solver.unref();
    log('✅ Bitcoin Solver restarted');
}

async function monitor() {
    checkCount++;
    const { nodeCount, pythonCount } = await checkProcesses();

    // Expect: 4+ node processes (bot + servers), 45+ python processes (solver)
    const botOk = nodeCount >= 2;
    const solverOk = pythonCount >= 40;

    const botStatus = botOk ? '✅ Running' : '❌ STOPPED';
    const solverStatus = solverOk ? '✅ Running' : '❌ STOPPED';

    console.log(`\n${'═'.repeat(60)}`);
    log(`🔍 WATCHDOG CHECK #${checkCount}`);
    console.log(`${'═'.repeat(60)}`);
    console.log(`📊 Node processes:   ${nodeCount} ${botOk ? '(Bot OK)' : '(Bot MISSING!)'}`);
    console.log(`📊 Python processes: ${pythonCount} ${solverOk ? '(Solver OK)' : '(Solver MISSING!)'}`);
    console.log(`\n| System              | Status         |`);
    console.log(`|---------------------|----------------|`);
    console.log(`| Ultra-Scalp Bot     | ${botStatus.padEnd(14)} |`);
    console.log(`| Bitcoin Solver (51) | ${solverStatus.padEnd(14)} |`);

    // Auto-restart if needed
    if (!botOk && !botRunning) {
        botRunning = true;
        await restartBot();
        setTimeout(() => botRunning = false, 30000); // Cooldown
    }

    if (!solverOk && !solverRunning) {
        solverRunning = true;
        await restartSolver();
        setTimeout(() => solverRunning = false, 60000); // Cooldown
    }

    if (botOk && solverOk) {
        log('💚 All systems healthy!');
    }
}

// Main
console.log('\n🔍 DUAL WATCHDOG - Trading Bot + Bitcoin Solver');
console.log('═══════════════════════════════════════════════════════════');
console.log('Monitoring: Ultra-Scalp Bot + Bitcoin Solver (51 workers)');
console.log('Check interval: 30 seconds');
console.log('Auto-restart: ENABLED');
console.log('═══════════════════════════════════════════════════════════\n');

// Initial check
monitor();

// Check every 30 seconds
setInterval(monitor, 30000);

console.log('👁️ Watchdog active. Press Ctrl+C to stop monitoring.\n');
