/**
 * CHEESE Trading Bot - Reinforcement Learning Agent
 * Self-learning trading agent using Q-Learning
 * Gets SMARTER with every trade
 * 
 * Author: Robert Terre
 * © 2025 All Rights Reserved
 */

const fs = require('fs');
const path = require('path');

class ReinforcementLearningAgent {
    constructor(config = {}) {
        this.config = {
            learningRate: config.learningRate || 0.1,      // How fast to learn
            discountFactor: config.discountFactor || 0.95, // Value future rewards
            explorationRate: config.explorationRate || 0.2, // Try new things
            minExploration: 0.01,                           // Always explore a bit
            explorationDecay: 0.995,                        // Explore less over time
            ...config
        };

        // Q-Table: state -> action -> reward estimate
        this.qTable = {};

        // Experience replay buffer
        this.experiences = [];
        this.maxExperiences = 10000;

        // Performance tracking
        this.totalReward = 0;
        this.tradeCount = 0;
        this.winCount = 0;

        // Load saved Q-table if exists
        this.loadQTable();

        console.log('🎓 Reinforcement Learning Agent initialized');
    }

    // Define possible states based on market conditions
    getState(marketData) {
        const { priceChange24h, rsi, sentiment, whaleSignal, volume } = marketData;

        // Discretize continuous values into states
        const priceState = priceChange24h > 3 ? 'up_strong' :
            priceChange24h > 1 ? 'up_mild' :
                priceChange24h > -1 ? 'neutral' :
                    priceChange24h > -3 ? 'down_mild' : 'down_strong';

        const rsiState = rsi > 70 ? 'overbought' :
            rsi > 50 ? 'bullish' :
                rsi > 30 ? 'bearish' : 'oversold';

        const sentimentState = sentiment > 0.6 ? 'greed' :
            sentiment < 0.4 ? 'fear' : 'neutral';

        const whaleState = whaleSignal === 'buy' ? 'accumulating' :
            whaleSignal === 'sell' ? 'distributing' : 'quiet';

        const volumeState = volume > 1.5 ? 'high' :
            volume > 0.75 ? 'normal' : 'low';

        return `${priceState}_${rsiState}_${sentimentState}_${whaleState}_${volumeState}`;
    }

    // Available actions
    getActions() {
        return ['buy_large', 'buy_small', 'hold', 'sell_small', 'sell_large'];
    }

    // Get Q-value for state-action pair
    getQValue(state, action) {
        if (!this.qTable[state]) {
            this.qTable[state] = {};
            for (const a of this.getActions()) {
                this.qTable[state][a] = 0;
            }
        }
        return this.qTable[state][action] || 0;
    }

    // Choose action using epsilon-greedy strategy
    chooseAction(state) {
        // Exploration: try random action
        if (Math.random() < this.config.explorationRate) {
            const actions = this.getActions();
            const randomAction = actions[Math.floor(Math.random() * actions.length)];
            console.log(`🎲 Exploring: ${randomAction}`);
            return randomAction;
        }

        // Exploitation: use learned best action
        const actions = this.getActions();
        let bestAction = actions[0];
        let bestValue = this.getQValue(state, bestAction);

        for (const action of actions) {
            const value = this.getQValue(state, action);
            if (value > bestValue) {
                bestValue = value;
                bestAction = action;
            }
        }

        console.log(`🧠 Exploiting learned strategy: ${bestAction} (Q=${bestValue.toFixed(3)})`);
        return bestAction;
    }

    // Update Q-value after receiving reward
    learn(state, action, reward, nextState) {
        const currentQ = this.getQValue(state, action);

        // Find max Q-value for next state
        let maxNextQ = 0;
        for (const a of this.getActions()) {
            maxNextQ = Math.max(maxNextQ, this.getQValue(nextState, a));
        }

        // Q-Learning update formula
        const newQ = currentQ + this.config.learningRate *
            (reward + this.config.discountFactor * maxNextQ - currentQ);

        if (!this.qTable[state]) this.qTable[state] = {};
        this.qTable[state][action] = newQ;

        // Store experience for replay
        this.experiences.push({ state, action, reward, nextState });
        if (this.experiences.length > this.maxExperiences) {
            this.experiences.shift();
        }

        // Update stats
        this.totalReward += reward;
        this.tradeCount++;
        if (reward > 0) this.winCount++;

        // Decay exploration rate
        this.config.explorationRate = Math.max(
            this.config.minExploration,
            this.config.explorationRate * this.config.explorationDecay
        );

        console.log(`📚 Learned: reward=${reward.toFixed(4)}, newQ=${newQ.toFixed(4)}`);

        // Auto-save periodically
        if (this.tradeCount % 10 === 0) {
            this.saveQTable();
        }
    }

    // Replay past experiences to learn faster
    experienceReplay(batchSize = 32) {
        if (this.experiences.length < batchSize) return;

        // Random sample from experiences
        const batch = [];
        for (let i = 0; i < batchSize; i++) {
            const idx = Math.floor(Math.random() * this.experiences.length);
            batch.push(this.experiences[idx]);
        }

        // Learn from batch
        for (const exp of batch) {
            this.learn(exp.state, exp.action, exp.reward, exp.nextState);
        }

        console.log(`🔄 Experience replay: learned from ${batchSize} past trades`);
    }

    // Calculate reward from trade result
    calculateReward(tradeResult) {
        const { profitPercent, executionTime, gasUsed, slippage } = tradeResult;

        let reward = 0;

        // Profit is main reward
        reward += profitPercent * 10; // Scale up profits

        // Penalize high slippage
        reward -= slippage * 2;

        // Small penalty for gas
        reward -= gasUsed / 1000000;

        // Reward fast execution
        if (executionTime < 5000) reward += 0.1;

        return reward;
    }

    // Get agent's decision for trading
    async getDecision(marketData) {
        const state = this.getState(marketData);
        const action = this.chooseAction(state);

        // Map action to trading parameters
        const actionMap = {
            'buy_large': { action: 'buy', size: 1.0, confidence: 0.9 },
            'buy_small': { action: 'buy', size: 0.3, confidence: 0.6 },
            'hold': { action: 'hold', size: 0, confidence: 0.5 },
            'sell_small': { action: 'sell', size: 0.3, confidence: 0.6 },
            'sell_large': { action: 'sell', size: 1.0, confidence: 0.9 }
        };

        return {
            ...actionMap[action],
            state,
            rawAction: action,
            explorationRate: this.config.explorationRate,
            stats: this.getStats()
        };
    }

    // Get agent performance stats
    getStats() {
        return {
            totalTrades: this.tradeCount,
            winRate: this.tradeCount > 0 ? (this.winCount / this.tradeCount * 100).toFixed(1) + '%' : 'N/A',
            totalReward: this.totalReward.toFixed(2),
            statesLearned: Object.keys(this.qTable).length,
            explorationRate: (this.config.explorationRate * 100).toFixed(1) + '%'
        };
    }

    // Save Q-table to file
    saveQTable() {
        const dataPath = path.join(__dirname, '../data');
        if (!fs.existsSync(dataPath)) {
            fs.mkdirSync(dataPath, { recursive: true });
        }

        const savePath = path.join(dataPath, 'rl-qtable.json');
        fs.writeFileSync(savePath, JSON.stringify({
            qTable: this.qTable,
            stats: {
                totalReward: this.totalReward,
                tradeCount: this.tradeCount,
                winCount: this.winCount,
                explorationRate: this.config.explorationRate
            }
        }, null, 2));

        console.log('💾 RL agent saved');
    }

    // Load Q-table from file
    loadQTable() {
        try {
            const savePath = path.join(__dirname, '../data/rl-qtable.json');
            if (fs.existsSync(savePath)) {
                const data = JSON.parse(fs.readFileSync(savePath, 'utf8'));
                this.qTable = data.qTable || {};
                this.totalReward = data.stats?.totalReward || 0;
                this.tradeCount = data.stats?.tradeCount || 0;
                this.winCount = data.stats?.winCount || 0;
                this.config.explorationRate = data.stats?.explorationRate || 0.2;
                console.log(`📂 RL agent loaded: ${Object.keys(this.qTable).length} states learned`);
            }
        } catch (e) {
            console.log('Starting with fresh RL agent');
        }
    }
}

module.exports = ReinforcementLearningAgent;
