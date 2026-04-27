/**
 * 🎓 BACKFILL LEARNING SCRIPT
 * Teaches the AI from past trading history (including losses)
 */

const { ethers } = require('ethers');
const RLAgent = require('./trading-engine/ai/agents/rl-agent');
const fs = require('fs');

const rl = new RLAgent();

// Manually define the recent losses to teach the AI
const PAST_TRADES = [
    {
        symbol: 'DOT',
        action: 'sell',
        result: 'loss',
        pnlPercent: -0.60, // -60% loss on DOT
        state: 'down_strong_bearish_fear_distributing_high' // Approximate state during crash
    },
    {
        symbol: 'LTC',
        action: 'sell',
        result: 'loss',
        pnlPercent: -0.05, // -5% loss
        state: 'down_mild_bearish_neutral_quiet_normal'
    },
    {
        symbol: 'WBNB',
        action: 'buy',
        result: 'profit',
        pnlPercent: 0.04, // +4% (small gains we made)
        state: 'up_mild_bullish_greed_accumulating_normal'
    }
];

async function backfill() {
    console.log('⏳ Backfilling AI memory with past trades...');

    for (const trade of PAST_TRADES) {
        console.log(`   Processing ${trade.symbol} ${trade.result} (${(trade.pnlPercent * 100).toFixed(1)}%)...`);

        let reward = 0;
        if (trade.result === 'loss') {
            // HEAVY penalty for losses
            reward = trade.pnlPercent * 100 * 2; // e.g. -60% -> -120 reward penalty
        } else {
            // Reward for profit
            reward = trade.pnlPercent * 100;
        }

        // Teach the agent
        // State: We approximate the state based on the outcome (simplification for recovery)
        const action = trade.action === 'buy' ? 'buy_large' : 'sell_large';
        const nextState = trade.result === 'loss' ? 'down_strong_oversold_fear_quiet_high' : 'up_mild_overbought_greed_quiet_normal';

        rl.learn(trade.state, action, reward, nextState);
    }

    // Save the learned knowledge
    rl.saveQTable();
    console.log('\n✅ Backfill Complete. AI has learned from past losses.');
    console.log(`   Total Knowledge: ${Object.keys(rl.qTable).length} states learned.`);
}

backfill();
