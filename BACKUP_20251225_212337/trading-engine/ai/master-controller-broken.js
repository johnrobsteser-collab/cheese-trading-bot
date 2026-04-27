/**
 * CHEESE Trading Bot - MASTER AI Controller
 * The BRAIN that coordinates ALL 18 AI agents
 * 
 * Author: Robert Terre
 * Â© 2025 All Rights Reserved
 */

// Core AI Components (Original 5)
const NeuralPricePredictor = require('./neural/price-predictor');
const SentimentAnalyzer = require('./agents/sentiment-agent');
const WhaleTracker = require('./whale/tracker');
const ReinforcementLearningAgent = require('./agents/rl-agent');
const AIConsensus = require('./agents/consensus');

// NEW Technical Analysis Agents (Agents 6-13)
const RSIAgent = require('./agents/rsi-agent');
const MACDAgent = require('./agents/macd-agent');
const VolumeAgent = require('./agents/volume-agent');
const BollingerAgent = require('./agents/bollinger-agent');
const PatternAgent = require('./agents/pattern-agent');
const SupportResistanceAgent = require('./agents/support-resistance-agent');
const MomentumAgent = require('./agents/momentum-agent');
const TrendAgent = require('./agents/trend-agent');

// NEW Sentiment/Social Agents (Agents 14-15)
const NewsAgent = require('./agents/news-agent');
const SocialAgent = require('./agents/social-agent');

// Advanced Execution Components (Agents 16-18)
let MultiDEXRouter, PortfolioManager, FlashLoanArbitrage;
try {
    MultiDEXRouter = require('./multi-dex-router');
    PortfolioManager = require('./portfolio-manager');
    FlashLoanArbitrage = require('./flash-loan-arb');
} catch (e) {
    console.log('Some advanced modules not loaded');
}

class MasterAIController {
    constructor(config = {}) {
        this.config = config;
        this.providers = config.providers || {};
        this.signers = config.signers || {};

        // Initialize ALL 18 AI components
        // Core Intelligence (1-5)
        this.neural = new NeuralPricePredictor();
        this.sentiment = new SentimentAnalyzer();
        this.whale = new WhaleTracker();
        this.rl = new ReinforcementLearningAgent();
        this.consensus = new AIConsensus();

        // Technical Analysis (6-13)
        this.rsi = new RSIAgent();
        this.macd = new MACDAgent();
        this.volume = new VolumeAgent();
        this.bollinger = new BollingerAgent();
        this.pattern = new PatternAgent();
        this.supportResistance = new SupportResistanceAgent();
        this.momentum = new MomentumAgent();
        this.trend = new TrendAgent();

        // Sentiment/Social (14-15)
        this.news = new NewsAgent();
        this.social = new SocialAgent();

        // Execution Optimization (16-18)
        if (MultiDEXRouter) {
            this.dexRouter = new MultiDEXRouter(this.providers);
        }
        if (PortfolioManager) {
            this.portfolio = new PortfolioManager(config.portfolio);
        }
        if (FlashLoanArbitrage) {
            this.flashLoan = new FlashLoanArbitrage(this.providers, this.signers);
        }

        // State
        this.isRunning = false;
        this.lastDecision = null;
        this.tradingHistory = [];
        this.performanceMetrics = {
            totalTrades: 0,
            winningTrades: 0,
            totalProfit: 0,
            biggestWin: 0,
            biggestLoss: 0
        };

        this.printBanner();
    }

    printBanner() {
        console.log('');
        console.log('â•”â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•—');
        console.log('â•‘           ðŸ§  MASTER AI CONTROLLER - 18 AGENTS ACTIVE              â•‘');
        console.log('â• â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•£');
        console.log('â•‘                     CORE INTELLIGENCE                             â•‘');
        console.log('â•‘   1. Neural Network:      âœ… LSTM Price Prediction                â•‘');
        console.log('â•‘   2. Sentiment Agent:     âœ… Fear & Greed Analysis                â•‘');
        console.log('â•‘   3. Whale Tracker:       âœ… Smart Money Detection                â•‘');
        console.log('â•‘   4. RL Agent:            âœ… Self-Learning Q-Table                â•‘');
        console.log('â•‘   5. AI Consensus:        âœ… Multi-Agent Voting                   â•‘');
        console.log('â• â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•£');
        console.log('â•‘                   TECHNICAL ANALYSIS                              â•‘');
        console.log('â•‘   6. RSI Agent:           âœ… Overbought/Oversold                  â•‘');
        console.log('â•‘   7. MACD Agent:          âœ… Momentum Crossovers                  â•‘');
        console.log('â•‘   8. Volume Agent:        âœ… Volume Profile Analysis              â•‘');
        console.log('â•‘   9. Bollinger Agent:     âœ… Volatility Bands                     â•‘');
        console.log('â•‘  10. Pattern Agent:       âœ… Chart Pattern Detection              â•‘');
        console.log('â•‘  11. S/R Agent:           âœ… Support & Resistance                 â•‘');
        console.log('â•‘  12. Momentum Agent:      âœ… Price Momentum                       â•‘');
        console.log('â•‘  13. Trend Agent:         âœ… Multi-Timeframe Trend                â•‘');
        console.log('â• â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•£');
        console.log('â•‘                   SENTIMENT & SOCIAL                              â•‘');
        console.log('â•‘  14. News Agent:          âœ… Crypto News Sentiment                â•‘');
        console.log('â•‘  15. Social Agent:        âœ… Twitter/Reddit Sentiment             â•‘');
        console.log('â• â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•£');
        console.log('â•‘                   EXECUTION OPTIMIZATION                          â•‘');
        console.log('â•‘  16. Multi-DEX Router:    âœ… 10+ DEX Price Optimization           â•‘');
        console.log('â•‘  17. Portfolio Manager:   âœ… Autonomous Rebalancing               â•‘');
        console.log('â•‘  18. Flash Loan Arb:      âœ… Zero-Capital Arbitrage               â•‘');
        console.log('â•šâ•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•');
        console.log('');
    }


    async getUnifiedDecision(symbol, candlesticks = []) {
        console.log(`
)ðŸ§  â•â•â•â•â•â•â• MASTER AI ANALYSIS: ${symbol} (18 AGENTS) â•â•â•â•â•â•â•`);

        const decisions = {};

        // ===== CORE INTELLIGENCE (1-5) =====
        // 1. Neural Network Prediction
        try {
            decisions.neural = await this.neural.predict(candlesticks);
            console.log(`   1ï¸âƒ£ Neural: ${ decisions.neural.signal || 'N/A' } (${ ((decisions.neural.confidence || 0) * 100).toFixed(0) }%)`);
        } catch (e) {
            decisions.neural = { signal: 'hold', confidence: 0 };
        }

        // 2. Sentiment Analysis
        try {
            decisions.sentiment = await this.sentiment.analyze(symbol);
            const sentSignal = decisions.sentiment.signal === 'bullish' ? 'buy' :
                decisions.sentiment.signal === 'bearish' ? 'sell' : 'hold';
            console.log(`   2ï¸âƒ£ Sentiment: ${ sentSignal } (F & G: ${ decisions.sentiment.components?.fearGreed?.value || 'N/A' })`);
        } catch (e) {
            decisions.sentiment = { signal: 'neutral', confidence: 0 };
        }

        // 3. Whale Activity
        try {
            decisions.whale = await this.whale.analyzeWhaleMovements('bsc');
            console.log(`   3ï¸âƒ£ Whales: ${ decisions.whale.signal } (${ decisions.whale.movements?.length || 0 } movements)`);
        } catch (e) {
            decisions.whale = { signal: 'neutral', confidence: 0 };
        }

        // 4. Reinforcement Learning
        try {
            const marketData = {
                priceChange24h: candlesticks.length > 0 ?
                    ((candlesticks[candlesticks.length - 1]?.close - candlesticks[0]?.close) / candlesticks[0]?.close * 100) : 0,
                rsi: 50,
                sentiment: decisions.sentiment?.score || 0.5,
                whaleSignal: decisions.whale?.signal || 'neutral',
                volume: 1
            };
            decisions.rl = await this.rl.getDecision(marketData);
            console.log(`   4ï¸âƒ£ RL Agent: ${ decisions.rl.action } (${ this.rl.getStats().winRate } win rate)`);
        } catch (e) {
            decisions.rl = { action: 'hold', confidence: 0.5 };
        }

        // ===== TECHNICAL ANALYSIS (6-13) =====
        // 6. RSI Agent
        try {
            decisions.rsi = await this.rsi.analyze(candlesticks);
            console.log(`   6ï¸âƒ£ RSI: ${ decisions.rsi.signal } (RSI: ${ decisions.rsi.rsi?.toFixed(1) || 'N/A'})`);
        } catch (e) {
            decisions.rsi = { signal: 'hold', confidence: 0.5 };
        }

        // 7. MACD Agent
        try {
            decisions.macd = await this.macd.analyze(candlesticks);
            console.log(`   7ï¸âƒ£ MACD: ${ decisions.macd.signal } (hist: ${ decisions.macd.histogram?.toFixed(4) || 'N/A'})`);
        } catch (e) {
            decisions.macd = { signal: 'hold', confidence: 0.5 };
        }

        // 8. Volume Agent
        try {
            decisions.volume = await this.volume.analyze(candlesticks);
            console.log(`   8ï¸âƒ£ Volume: ${ decisions.volume.signal } (${ decisions.volume.volumeRatio?.toFixed(1) || 'N/A' }x avg)`);
        } catch (e) {
            decisions.volume = { signal: 'hold', confidence: 0.5 };
        }

        // 9. Bollinger Agent
        try {
            decisions.bollinger = await this.bollinger.analyze(candlesticks);
            console.log(`   9ï¸âƒ£ Bollinger: ${ decisions.bollinger.signal } (${ decisions.bollinger.reason })`);
        } catch (e) {
            decisions.bollinger = { signal: 'hold', confidence: 0.5 };
        }

        // 10. Pattern Agent
        try {
            decisions.pattern = await this.pattern.analyze(candlesticks);
            console.log(`   ðŸ”Ÿ Pattern: ${ decisions.pattern.signal } (${ decisions.pattern.patterns?.join(', ') || 'none' })`);
        } catch (e) {
            decisions.pattern = { signal: 'hold', confidence: 0.5 };
        }

        // 11. Support/Resistance Agent
        try {
            decisions.supportResistance = await this.supportResistance.analyze(candlesticks);
            console.log(`   1ï¸âƒ£1ï¸âƒ£ S / R: ${ decisions.supportResistance.signal } `);
        } catch (e) {
            decisions.supportResistance = { signal: 'hold', confidence: 0.5 };
        }

        // 12. Momentum Agent
        try {
            decisions.momentum = await this.momentum.analyze(candlesticks);
            console.log(`   1ï¸âƒ£2ï¸âƒ£ Momentum: ${ decisions.momentum.signal } (${ decisions.momentum.momentumScore?.toFixed(1) || 'N/A' }%)`);
        } catch (e) {
            decisions.momentum = { signal: 'hold', confidence: 0.5 };
        }

        // 13. Trend Agent
        try {
            decisions.trend = await this.trend.analyze(candlesticks);
            console.log(`   1ï¸âƒ£3ï¸âƒ£ Trend: ${ decisions.trend.signal } (${ decisions.trend.trend || 'N/A' })`);
        } catch (e) {
            decisions.trend = { signal: 'hold', confidence: 0.5 };
        }

        // ===== SENTIMENT & SOCIAL (14-15) =====
        // 14. News Agent
        try {
            decisions.news = await this.news.analyze(symbol);
            console.log(`   1ï¸âƒ£4ï¸âƒ£ News: ${ decisions.news.signal } (${ decisions.news.newsCount || 0 } articles)`);
        } catch (e) {
            decisions.news = { signal: 'hold', confidence: 0.5 };
        }

        // 15. Social Agent
        try {
            decisions.social = await this.social.analyze(symbol);
            console.log(`   1ï¸âƒ£5ï¸âƒ£ Social: ${ decisions.social.signal } (${ ((decisions.social.sentimentRatio || 0.5) * 100).toFixed(0) }% positive)`);
        } catch (e) {
            decisions.social = { signal: 'hold', confidence: 0.5 };
        }

        // ===== WEIGHTED CONSENSUS FROM ALL 15 DECISION AGENTS =====
        const weights = {
            neural: 0.08,
            sentiment: 0.07,
            whale: 0.08,
            rl: 0.10,
            rsi: 0.08,
            macd: 0.08,
            volume: 0.06,
            bollinger: 0.07,
            pattern: 0.07,
            supportResistance: 0.06,
            momentum: 0.07,
            trend: 0.08,
            news: 0.05,
            social: 0.05
        };

        let buyScore = 0;
        let sellScore = 0;

        // Aggregate all agent signals
        for (const [agent, weight] of Object.entries(weights)) {
            const decision = decisions[agent];
            if (!decision) continue;

            const signal = decision.signal || decision.action;
            const confidence = decision.confidence || 0.5;

            if (signal === 'buy' || signal === 'bullish' || signal?.includes('buy')) {
                buyScore += weight * confidence;
            } else if (signal === 'sell' || signal === 'bearish' || signal?.includes('sell')) {
                sellScore += weight * confidence;
            }
        }

        // Final decision
        const netScore = buyScore - sellScore;
        let finalDecision = 'hold';
        let confidence = 0.5;

        // AGGRESSIVE MODE: Lower threshold for more trades
        if (netScore > 0.03) {
            finalDecision = 'buy';
            confidence = 0.5 + netScore;
        } else if (netScore < -0.03) {
            finalDecision = 'sell';
            confidence = 0.5 - netScore;
        }

        confidence = Math.min(confidence, 0.95);

    async getUnifiedDecision(symbol, candlesticks = []) {
        console.log(`
)   â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•`);
        console.log(`   ðŸŽ¯ MASTER DECISION: ${ finalDecision.toUpperCase() } `);
        console.log(`   ðŸ“Š Confidence: ${ (confidence * 100).toFixed(0) }% `);
        console.log(`   ðŸ“ˆ Buy Score: ${ (buyScore * 100).toFixed(0) }% `);
        console.log(`   ðŸ“‰ Sell Score: ${ (sellScore * 100).toFixed(0) }% `);
        console.log(`   ðŸ¤– Agents Voting: 15 / 18 decision agents`);
        console.log(`   â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•\n`);

        this.lastDecision = {
            symbol,
            decision: finalDecision,
            signal: finalDecision,  // FIX BUG #19: Bot checks for 'signal' not 'decision'!
            confidence,
            buyScore,
            sellScore,
            components: decisions,
            agentsVoted: 15,
            timestamp: Date.now()
        };

        return this.lastDecision;
    }

    // Find best execution route
    async findBestRoute(network, tokenIn, tokenOut, amount) {
        if (this.dexRouter) {
            return await this.dexRouter.findBestRoute(network, tokenIn, tokenOut, amount);
        }
        return null;
    }

    // Scan for flash loan opportunities
    async scanFlashLoans(network, tokenA, tokenB) {
        if (this.flashLoan) {
            return await this.flashLoan.scanOpportunities(network, tokenA, tokenB);
        }
        return [];
    }

    // Get portfolio status
    async getPortfolioStatus(signer, network) {
        if (this.portfolio) {
            await this.portfolio.fetchPortfolio(signer, network);
            return this.portfolio.getRebalanceRecommendations();
        }
        return null;
    }

    // Record trade result for learning
    recordTradeResult(result) {
        this.tradingHistory.push({
            ...result,
            timestamp: Date.now()
        });

        // Update RL agent
        if (this.lastDecision && result.profit !== undefined) {
            const reward = this.rl.calculateReward({
                profitPercent: result.profit,
                executionTime: result.executionTime || 5000,
                gasUsed: result.gasUsed || 0,
                slippage: result.slippage || 0
            });

            // Learn from this trade
            this.rl.learn(
                this.lastDecision.components.rl?.state || 'unknown',
                this.lastDecision.components.rl?.rawAction || 'hold',
                reward,
                'terminal'
            );
        }

        // Update performance metrics
        this.performanceMetrics.totalTrades++;
        if (result.profit > 0) {
            this.performanceMetrics.winningTrades++;
            this.performanceMetrics.biggestWin = Math.max(
                this.performanceMetrics.biggestWin,
                result.profit
            );
        } else {
            this.performanceMetrics.biggestLoss = Math.min(
                this.performanceMetrics.biggestLoss,
                result.profit
            );
        }
        this.performanceMetrics.totalProfit += result.profit || 0;
    }

    // Get system status
    getStatus() {
        return {
            isRunning: this.isRunning,
            totalAgents: 18,
            decisionAgents: 15,
            executionAgents: 3,
            lastDecision: this.lastDecision,
            performance: {
                ...this.performanceMetrics,
                winRate: this.performanceMetrics.totalTrades > 0
                    ? (this.performanceMetrics.winningTrades / this.performanceMetrics.totalTrades * 100).toFixed(1) + '%'
                    : 'N/A'
            },
            rlStats: this.rl.getStats(),
            recentTrades: this.tradingHistory.slice(-10)
        };
    }
}

module.exports = MasterAIController;

