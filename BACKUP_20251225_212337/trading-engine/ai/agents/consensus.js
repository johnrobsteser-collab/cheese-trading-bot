/**
 * CHEESE Trading Bot - Multi-Agent AI Consensus System
 * Combines multiple specialized AI agents for final trading decision
 * 
 * Author: Robert Terre
 * © 2025 All Rights Reserved
 */

const NeuralPricePredictor = require('../neural/price-predictor');
const WhaleTracker = require('../whale/tracker');
const SentimentAnalyzer = require('./sentiment-agent');

class AIConsensus {
    constructor(config = {}) {
        this.config = {
            minConsensus: config.minConsensus || 0.6, // 60% agreement needed
            ...config
        };

        // Initialize agents
        this.priceAgent = new NeuralPricePredictor();
        this.whaleAgent = new WhaleTracker();
        this.sentimentAgent = new SentimentAnalyzer();

        // Agent weights (can be adjusted based on performance)
        this.weights = {
            neural: 0.35,      // Neural network prediction
            whale: 0.25,       // Whale movements
            sentiment: 0.20,   // Market sentiment
            technical: 0.20    // Technical indicators (from main bot)
        };

        console.log('🤖 AI Consensus System initialized with 4 agents');
    }

    // Train neural network with historical data
    async trainNeuralAgent(candlesticks) {
        return await this.priceAgent.train(candlesticks);
    }

    // Get consensus decision from all agents
    async getConsensus(symbol, candlesticks, technicalSignal) {
        console.log(`\n🤖 AI Consensus Analysis for ${symbol}...`);

        const votes = [];
        const agentResults = {};

        // Agent 1: Neural Network Prediction
        try {
            const neuralResult = await this.priceAgent.predict(candlesticks);
            if (neuralResult.success) {
                votes.push({
                    agent: 'neural',
                    signal: neuralResult.signal,
                    confidence: neuralResult.confidence,
                    weight: this.weights.neural
                });
                agentResults.neural = neuralResult;
                console.log(`   🧠 Neural: ${neuralResult.signal.toUpperCase()} (${(neuralResult.confidence * 100).toFixed(0)}%)`);
            }
        } catch (e) {
            console.log(`   🧠 Neural: unavailable`);
        }

        // Agent 2: Whale Tracker
        try {
            const whaleResult = await this.whaleAgent.analyzeWhaleMovements('bsc');
            if (whaleResult.signal !== 'neutral') {
                votes.push({
                    agent: 'whale',
                    signal: whaleResult.signal,
                    confidence: whaleResult.confidence,
                    weight: this.weights.whale
                });
            }
            agentResults.whale = whaleResult;
            console.log(`   🐋 Whale: ${whaleResult.signal.toUpperCase()} (${(whaleResult.confidence * 100).toFixed(0)}%)`);
        } catch (e) {
            console.log(`   🐋 Whale: unavailable`);
        }

        // Agent 3: Sentiment Analyzer
        try {
            const sentimentResult = await this.sentimentAgent.analyze(symbol);
            const sentimentSignal = sentimentResult.signal === 'bullish' ? 'buy' :
                sentimentResult.signal === 'bearish' ? 'sell' : 'hold';
            votes.push({
                agent: 'sentiment',
                signal: sentimentSignal,
                confidence: sentimentResult.confidence,
                weight: this.weights.sentiment
            });
            agentResults.sentiment = sentimentResult;
            console.log(`   📰 Sentiment: ${sentimentSignal.toUpperCase()} (${(sentimentResult.confidence * 100).toFixed(0)}%)`);
        } catch (e) {
            console.log(`   📰 Sentiment: unavailable`);
        }

        // Agent 4: Technical Analysis (from main bot)
        if (technicalSignal) {
            votes.push({
                agent: 'technical',
                signal: technicalSignal.signal || 'hold',
                confidence: technicalSignal.confidence || 0.5,
                weight: this.weights.technical
            });
            agentResults.technical = technicalSignal;
            console.log(`   📊 Technical: ${(technicalSignal.signal || 'hold').toUpperCase()} (${((technicalSignal.confidence || 0.5) * 100).toFixed(0)}%)`);
        }

        // Calculate weighted consensus
        return this.calculateConsensus(votes, agentResults);
    }

    // Calculate final consensus decision
    calculateConsensus(votes, agentResults) {
        if (votes.length === 0) {
            return {
                decision: 'hold',
                confidence: 0,
                reason: 'No agent data available',
                agents: agentResults
            };
        }

        // Calculate weighted scores for each direction
        let buyScore = 0;
        let sellScore = 0;
        let holdScore = 0;
        let totalWeight = 0;

        for (const vote of votes) {
            const weightedConfidence = vote.confidence * vote.weight;
            totalWeight += vote.weight;

            if (vote.signal === 'buy') buyScore += weightedConfidence;
            else if (vote.signal === 'sell') sellScore += weightedConfidence;
            else holdScore += weightedConfidence;
        }

        // Normalize
        const normFactor = totalWeight || 1;
        buyScore /= normFactor;
        sellScore /= normFactor;
        holdScore /= normFactor;

        // Determine consensus
        let decision = 'hold';
        let confidence = holdScore;

        if (buyScore > sellScore && buyScore > holdScore && buyScore >= this.config.minConsensus * 0.5) {
            decision = 'buy';
            confidence = buyScore;
        } else if (sellScore > buyScore && sellScore > holdScore && sellScore >= this.config.minConsensus * 0.5) {
            decision = 'sell';
            confidence = sellScore;
        }

        // Generate reason
        const agreementCount = votes.filter(v => v.signal === decision).length;
        const reason = `${agreementCount}/${votes.length} agents agree: ${decision.toUpperCase()} (weighted score: ${(confidence * 100).toFixed(0)}%)`;

        console.log(`   \n   🎯 CONSENSUS: ${decision.toUpperCase()} (${(confidence * 100).toFixed(0)}% confidence)`);

        return {
            decision,
            confidence,
            scores: { buy: buyScore, sell: sellScore, hold: holdScore },
            agreement: agreementCount / votes.length,
            reason,
            agents: agentResults
        };
    }

    // Adjust agent weights based on performance
    adjustWeights(agentPerformance) {
        // Increase weight for better-performing agents
        for (const [agent, metrics] of Object.entries(agentPerformance)) {
            if (this.weights[agent]) {
                const accuracy = metrics.correct / (metrics.total || 1);
                // Adjust toward the mean weighted by accuracy
                this.weights[agent] = 0.7 * this.weights[agent] + 0.3 * accuracy;
            }
        }

        // Normalize weights to sum to 1
        const total = Object.values(this.weights).reduce((a, b) => a + b, 0);
        for (const key in this.weights) {
            this.weights[key] /= total;
        }

        console.log('📊 Updated agent weights:', this.weights);
    }
}

module.exports = AIConsensus;
