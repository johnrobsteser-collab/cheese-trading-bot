/**
 * ╔════════════════════════════════════════════════════════════════╗
 * ║  ANTIGRAVITY × ROBERT TERRE - GENETIC EVOLUTION ENGINE          ║
 * ║  Strategies that EVOLVE and improve automatically               ║
 * ╚════════════════════════════════════════════════════════════════╝
 * 
 * Uses genetic algorithms to evolve trading strategies
 * Survival of the fittest - best strategies reproduce
 * 
 * Authors: Antigravity AI × Robert Terre
 * © 2025 All Rights Reserved
 */

const fs = require('fs');
const path = require('path');

class GeneticStrategyEvolution {
    constructor(config = {}) {
        this.config = {
            populationSize: config.populationSize || 20,
            mutationRate: config.mutationRate || 0.1,
            crossoverRate: config.crossoverRate || 0.7,
            eliteCount: config.eliteCount || 2, // Best strategies always survive
            generations: 0,
            ...config
        };

        // Strategy genes (parameters that evolve)
        this.geneRanges = {
            rsiOversold: { min: 15, max: 35 },
            rsiOverbought: { min: 65, max: 85 },
            smaShort: { min: 5, max: 20 },
            smaLong: { min: 20, max: 100 },
            stopLossPercent: { min: 1, max: 10 },
            takeProfitPercent: { min: 2, max: 30 },
            tradeSize: { min: 0.1, max: 1.0 },
            buyThreshold: { min: 0.55, max: 0.8 },
            sellThreshold: { min: 0.2, max: 0.45 },
            momentumWeight: { min: 0.1, max: 0.5 },
            sentimentWeight: { min: 0.1, max: 0.5 }
        };

        // Population of strategies
        this.population = [];
        this.bestStrategy = null;
        this.evolutionHistory = [];

        // Initialize or load population
        this.loadPopulation() || this.initializePopulation();

        console.log('🧬 Genetic Evolution Engine initialized');
        console.log(`   Population: ${this.population.length} strategies`);
        console.log(`   Generation: ${this.config.generations}`);
    }

    // Create random strategy (first generation)
    createRandomStrategy() {
        const strategy = { id: this.generateId(), fitness: 0, trades: 0, wins: 0 };

        for (const [gene, range] of Object.entries(this.geneRanges)) {
            strategy[gene] = range.min + Math.random() * (range.max - range.min);
        }

        return strategy;
    }

    // Initialize first population
    initializePopulation() {
        this.population = [];
        for (let i = 0; i < this.config.populationSize; i++) {
            this.population.push(this.createRandomStrategy());
        }
        console.log(`🌱 Created initial population of ${this.population.length} strategies`);
    }

    // Generate unique ID
    generateId() {
        return 'strat_' + Math.random().toString(36).substr(2, 9);
    }

    // Calculate fitness based on backtest/live results
    calculateFitness(strategy, results) {
        const { totalReturn, maxDrawdown, winRate, sharpeRatio, totalTrades } = results;

        // Multi-factor fitness function
        let fitness = 0;

        // Returns (primary factor)
        fitness += totalReturn * 100;

        // Risk-adjusted returns
        fitness += (sharpeRatio || 0) * 10;

        // Win rate bonus
        fitness += winRate * 20;

        // Drawdown penalty
        fitness -= maxDrawdown * 50;

        // Minimum trades requirement
        if (totalTrades < 5) fitness *= 0.5;

        strategy.fitness = fitness;
        strategy.trades = totalTrades;
        strategy.wins = Math.round(totalTrades * winRate);

        return fitness;
    }

    // Select parent using tournament selection
    selectParent() {
        const tournamentSize = 3;
        let best = null;

        for (let i = 0; i < tournamentSize; i++) {
            const idx = Math.floor(Math.random() * this.population.length);
            const candidate = this.population[idx];
            if (!best || candidate.fitness > best.fitness) {
                best = candidate;
            }
        }

        return best;
    }

    // Crossover two parent strategies
    crossover(parent1, parent2) {
        const child = { id: this.generateId(), fitness: 0, trades: 0, wins: 0 };

        for (const gene of Object.keys(this.geneRanges)) {
            // Blend crossover
            if (Math.random() < 0.5) {
                child[gene] = parent1[gene];
            } else {
                child[gene] = parent2[gene];
            }

            // Occasionally blend values
            if (Math.random() < 0.3) {
                child[gene] = (parent1[gene] + parent2[gene]) / 2;
            }
        }

        return child;
    }

    // Mutate strategy genes
    mutate(strategy) {
        for (const [gene, range] of Object.entries(this.geneRanges)) {
            if (Math.random() < this.config.mutationRate) {
                // Small random change
                const change = (Math.random() - 0.5) * 0.2 * (range.max - range.min);
                strategy[gene] = Math.max(range.min, Math.min(range.max, strategy[gene] + change));
            }
        }
        return strategy;
    }

    // Evolve to next generation
    evolve() {
        console.log(`\n🧬 Evolving generation ${this.config.generations + 1}...`);

        // Sort by fitness
        this.population.sort((a, b) => b.fitness - a.fitness);

        // Track best
        this.bestStrategy = { ...this.population[0] };
        this.evolutionHistory.push({
            generation: this.config.generations,
            bestFitness: this.bestStrategy.fitness,
            avgFitness: this.population.reduce((s, p) => s + p.fitness, 0) / this.population.length
        });

        console.log(`   Best fitness: ${this.bestStrategy.fitness.toFixed(2)}`);
        console.log(`   Best strategy: RSI ${this.bestStrategy.rsiOversold.toFixed(0)}-${this.bestStrategy.rsiOverbought.toFixed(0)}, SL ${this.bestStrategy.stopLossPercent.toFixed(1)}%, TP ${this.bestStrategy.takeProfitPercent.toFixed(1)}%`);

        // Create new generation
        const newPopulation = [];

        // Elitism - keep best strategies
        for (let i = 0; i < this.config.eliteCount; i++) {
            newPopulation.push({ ...this.population[i] });
        }

        // Fill rest with offspring
        while (newPopulation.length < this.config.populationSize) {
            if (Math.random() < this.config.crossoverRate) {
                // Crossover
                const parent1 = this.selectParent();
                const parent2 = this.selectParent();
                let child = this.crossover(parent1, parent2);
                child = this.mutate(child);
                newPopulation.push(child);
            } else {
                // Mutation only
                const parent = this.selectParent();
                let child = { ...parent, id: this.generateId(), fitness: 0 };
                child = this.mutate(child);
                newPopulation.push(child);
            }
        }

        this.population = newPopulation;
        this.config.generations++;

        // Save progress
        this.savePopulation();

        return this.bestStrategy;
    }

    // Get best strategy for trading
    getBestStrategy() {
        if (!this.bestStrategy && this.population.length > 0) {
            this.population.sort((a, b) => b.fitness - a.fitness);
            this.bestStrategy = this.population[0];
        }
        return this.bestStrategy;
    }

    // Convert strategy to trading parameters
    getStrategyParams(strategy = null) {
        const s = strategy || this.getBestStrategy();
        if (!s) return null;

        return {
            rsi: {
                oversold: s.rsiOversold,
                overbought: s.rsiOverbought
            },
            sma: {
                short: Math.round(s.smaShort),
                long: Math.round(s.smaLong)
            },
            risk: {
                stopLoss: s.stopLossPercent,
                takeProfit: s.takeProfitPercent,
                tradeSize: s.tradeSize
            },
            thresholds: {
                buy: s.buyThreshold,
                sell: s.sellThreshold
            },
            weights: {
                momentum: s.momentumWeight,
                sentiment: s.sentimentWeight
            }
        };
    }

    // Save population to file
    savePopulation() {
        const dataPath = path.join(__dirname, 'data');
        if (!fs.existsSync(dataPath)) {
            fs.mkdirSync(dataPath, { recursive: true });
        }

        fs.writeFileSync(
            path.join(dataPath, 'genetic-population.json'),
            JSON.stringify({
                generation: this.config.generations,
                population: this.population,
                bestStrategy: this.bestStrategy,
                history: this.evolutionHistory.slice(-100)
            }, null, 2)
        );
    }

    // Load population from file
    loadPopulation() {
        try {
            const savePath = path.join(__dirname, 'data/genetic-population.json');
            if (fs.existsSync(savePath)) {
                const data = JSON.parse(fs.readFileSync(savePath, 'utf8'));
                this.config.generations = data.generation || 0;
                this.population = data.population || [];
                this.bestStrategy = data.bestStrategy;
                this.evolutionHistory = data.history || [];
                console.log(`📂 Loaded generation ${this.config.generations} population`);
                return true;
            }
        } catch (e) {
            console.log('Starting with fresh population');
        }
        return false;
    }

    // Get evolution stats
    getStats() {
        return {
            generation: this.config.generations,
            populationSize: this.population.length,
            bestFitness: this.bestStrategy?.fitness?.toFixed(2) || 'N/A',
            bestWinRate: this.bestStrategy ?
                `${((this.bestStrategy.wins / (this.bestStrategy.trades || 1)) * 100).toFixed(1)}%` : 'N/A',
            recentEvolution: this.evolutionHistory.slice(-5)
        };
    }
}

module.exports = GeneticStrategyEvolution;
