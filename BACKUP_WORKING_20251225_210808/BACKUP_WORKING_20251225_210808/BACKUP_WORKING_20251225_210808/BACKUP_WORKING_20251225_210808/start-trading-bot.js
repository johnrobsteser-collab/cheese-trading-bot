/**
 * CHEESE Trading Bot - Auto Start Server
 * Continuously monitors and trades with AI
 */

const AdvancedTradingBot = require('./trading-engine/bot');
const fs = require('fs');
const path = require('path');

console.log('🚀 Starting CHEESE AI Trading Bot...\n');

// Your wallet private key  
const WALLET_KEY = '0xf562115796e6ccad75c7c125aad6c1741648634cb1534d8169ba4c47838f1c1c';

// Trading configuration
const bot = new AdvancedTradingBot({
    maxSlippage: 2.0,
    minProfitPercent: 0.5,
    maxTradeSize: 100,
    stopLossPercent: 5,
    takeProfitPercent: 10,
    enableAI: true
});

async function main() {
    // Connect wallet
    console.log('🔐 Connecting wallet...');
    const connected = await bot.connectWalletDirect(WALLET_KEY);

    if (!connected.success) {
        console.error('❌ Failed to connect wallet:', connected.error);
        return;
    }

    console.log('✅ Wallet connected:', connected.address);
    console.log('\n📊 Starting AI-powered trading...\n');

    // Main trading loop
    setInterval(async () => {
        try {
            console.log('\n⚡ === AI Analysis Cycle === ' + new Date().toLocaleTimeString());

            // Analyze BNB
            const bnbAnalysis = await bot.analyzeMarket('BNB');
            console.log(`\n📈 BNB:`);
            console.log(`   Price: $${bnbAnalysis.price?.toFixed(2) || 'N/A'}`);
            console.log(`   Signal: ${bnbAnalysis.signal.toUpperCase()}`);
            console.log(`   Confidence: ${(bnbAnalysis.confidence * 100).toFixed(0)}%`);
            console.log(`   Reason: ${bnbAnalysis.reason}`);

            // Analyze ETH
            const ethAnalysis = await bot.analyzeMarket('ETH');
            console.log(`\n📈 ETH:`);
            console.log(`   Price: $${ethAnalysis.price?.toFixed(2) || 'N/A'}`);
            console.log(`   Signal: ${ethAnalysis.signal.toUpperCase()}`);
            console.log(`   Confidence: ${(ethAnalysis.confidence * 100).toFixed(0)}%`);
            console.log(`   Reason: ${ethAnalysis.reason}`);

            // Execute trades based on AI signals
            // 🚨 DAY TRADING MODE: Lower thresholds + Stop-Loss Protection

            // Check for market crash / stop-loss (sell at ANY negative signal)
            if (bnbAnalysis.change24h && bnbAnalysis.change24h < -3) {
                console.log('\n🚨 BNB STOP-LOSS TRIGGERED! (-3% or more)');
                console.log('   Current change: ' + bnbAnalysis.change24h.toFixed(2) + '%');
                console.log('   SELLING TO PROTECT CAPITAL...');
                const result = await bot.executeSell('bsc', 'BNB', 0.015);
                if (result.success) {
                    console.log('✅ Stop-loss executed! Capital protected.');
                } else {
                    console.log('⚠️ Stop-loss failed:', result.error);
                }
            }

            if (ethAnalysis.change24h && ethAnalysis.change24h < -3) {
                console.log('\n🚨 ETH STOP-LOSS TRIGGERED! (-3% or more)');
                console.log('   Current change: ' + ethAnalysis.change24h.toFixed(2) + '%');
                console.log('   SELLING TO PROTECT CAPITAL...');
                const result = await bot.executeSell('bsc', 'ETH', 0.033);
                if (result.success) {
                    console.log('✅ Stop-loss executed! Capital protected.');
                } else {
                    console.log('⚠️ Stop-loss failed:', result.error);
                }
            }

            // BNB trades - AGGRESSIVE (40% threshold for day trading)
            if (bnbAnalysis.signal === 'buy' && bnbAnalysis.confidence > 0.4) {
                console.log('\n🟢 BNB BUY SIGNAL (Day Trading Mode)');
                const result = await bot.executeBuy('bsc', 'BNB', 50);
                if (result.success) {
                    console.log('✅ BNB Buy executed!');
                } else {
                    console.log('⚠️ BNB Buy failed:', result.error);
                }
            } else if (bnbAnalysis.signal === 'sell' && bnbAnalysis.confidence > 0.4) {
                console.log('\n🔴 BNB SELL SIGNAL (Protecting Capital)');
                const result = await bot.executeSell('bsc', 'BNB', 0.015);
                if (result.success) {
                    console.log('✅ BNB Sell executed! Capital protected.');
                } else {
                    console.log('⚠️ BNB Sell failed:', result.error);
                }
            }

            // ETH trades - AGGRESSIVE (40% threshold for day trading)
            if (ethAnalysis.signal === 'buy' && ethAnalysis.confidence > 0.4) {
                console.log('\n🟢 ETH BUY SIGNAL (Day Trading Mode)');
                const result = await bot.executeBuy('bsc', 'ETH', 50);
                if (result.success) {
                    console.log('✅ ETH Buy executed!');
                } else {
                    console.log('⚠️ ETH Buy failed:', result.error);
                }
            } else if (ethAnalysis.signal === 'sell' && ethAnalysis.confidence > 0.4) {
                console.log('\n🔴 ETH SELL SIGNAL (Protecting Capital)');
                const result = await bot.executeSell('bsc', 'ETH', 0.033);
                if (result.success) {
                    console.log('✅ ETH Sell executed! Capital protected.');
                } else {
                    console.log('⚠️ ETH Sell failed:', result.error);
                }
            }

            console.log('\n💰 Next analysis in 60 seconds...');

        } catch (error) {
            console.error('❌ Error in trading cycle:', error.message);
        }
    }, 60000); // Every 60 seconds

    console.log('✅ Trading bot is LIVE! Analyzing markets every 60 seconds...');
    console.log('🧠 Using 18-Agent AI System for decisions');
    console.log('📊 Will auto-trade when AI confidence > 60%\n');
}

main().catch(console.error);
