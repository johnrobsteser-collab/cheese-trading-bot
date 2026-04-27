/**
 * ╔════════════════════════════════════════════════════════════════════════╗
 * ║  ANTIGRAVITY × ROBERT TERRE - SWARM INTELLIGENCE ENGINE                 ║
 * ║  Collective AI using ant colony & particle swarm optimization           ║
 * ╚════════════════════════════════════════════════════════════════════════╝
 * 
 * Multiple AI "ants" explore the trading space
 * Best paths strengthen, creating emergent optimal strategies
 * 
 * Authors: Antigravity AI × Robert Terre
 * © 2025 All Rights Reserved
 */

class SwarmIntelligence {
    constructor(config = {}) {
        this.config = {
            antCount: config.antCount || 50,
            pheromoneDecay: config.pheromoneDecay || 0.1,
            alpha: config.alpha || 1.0, // Pheromone importance
            beta: config.beta || 2.0,   // Heuristic importance
            particleCount: config.particleCount || 30,
            inertia: config.inertia || 0.7,
            cognitive: config.cognitive || 1.5,
            social: config.social || 1.5,
            ...config
        };

        // Pheromone trails (ACO)
        this.pheromones = {};

        // Particle swarm state
        this.particles = [];
        this.globalBest = null;
        this.globalBestFitness = -Infinity;

        console.log('🐜 Swarm Intelligence initialized');
        console.log(`   ${this.config.antCount} ants + ${this.config.particleCount} particles`);
    }

    // ═══════════════════════════════════════════════════════════════
    // ANT COLONY OPTIMIZATION (ACO)
    // ═══════════════════════════════════════════════════════════════

    // Find optimal trading path using ACO
    async antColonyOptimize(nodes, evaluator) {
        console.log('\n🐜 Starting Ant Colony Optimization...');

        const iterations = 100;
        let bestPath = null;
        let bestScore = -Infinity;

        // Initialize pheromones
        for (const node of nodes) {
            this.pheromones[node.id] = 1.0;
        }

        for (let iter = 0; iter < iterations; iter++) {
            const paths = [];

            // Each ant builds a solution
            for (let ant = 0; ant < this.config.antCount; ant++) {
                const path = this.constructAntPath(nodes);
                const score = evaluator(path);
                paths.push({ path, score });

                if (score > bestScore) {
                    bestScore = score;
                    bestPath = path;
                }
            }

            // Update pheromones
            this.updatePheromones(paths);

            // Log progress
            if (iter % 20 === 0) {
                console.log(`   Iteration ${iter}: Best score = ${bestScore.toFixed(4)}`);
            }
        }

        console.log(`   ✅ ACO complete. Best score: ${bestScore.toFixed(4)}`);
        return { path: bestPath, score: bestScore };
    }

    // Ant constructs a path based on pheromones
    constructAntPath(nodes) {
        const path = [];
        const available = [...nodes];

        while (available.length > 0) {
            const probabilities = this.calculateProbabilities(available);
            const selected = this.rouletteSelect(available, probabilities);

            path.push(selected);
            available.splice(available.indexOf(selected), 1);
        }

        return path;
    }

    // Calculate movement probabilities
    calculateProbabilities(nodes) {
        const probs = [];
        let sum = 0;

        for (const node of nodes) {
            const pheromone = Math.pow(this.pheromones[node.id] || 1, this.config.alpha);
            const heuristic = Math.pow(node.attractiveness || 1, this.config.beta);
            const prob = pheromone * heuristic;
            probs.push(prob);
            sum += prob;
        }

        return probs.map(p => p / sum);
    }

    // Roulette wheel selection
    rouletteSelect(items, probabilities) {
        const r = Math.random();
        let cumulative = 0;

        for (let i = 0; i < items.length; i++) {
            cumulative += probabilities[i];
            if (r <= cumulative) return items[i];
        }

        return items[items.length - 1];
    }

    // Update pheromone trails
    updatePheromones(paths) {
        // Evaporation
        for (const key in this.pheromones) {
            this.pheromones[key] *= (1 - this.config.pheromoneDecay);
        }

        // Deposit new pheromones
        for (const { path, score } of paths) {
            const deposit = score > 0 ? score : 0.01;
            for (const node of path) {
                this.pheromones[node.id] = (this.pheromones[node.id] || 0) + deposit;
            }
        }
    }

    // ═══════════════════════════════════════════════════════════════
    // PARTICLE SWARM OPTIMIZATION (PSO)
    // ═══════════════════════════════════════════════════════════════

    // Initialize particle swarm
    initializeParticles(dimensions, bounds) {
        this.particles = [];

        for (let i = 0; i < this.config.particleCount; i++) {
            const position = [];
            const velocity = [];

            for (let d = 0; d < dimensions; d++) {
                const range = bounds[d].max - bounds[d].min;
                position.push(bounds[d].min + Math.random() * range);
                velocity.push((Math.random() - 0.5) * range * 0.1);
            }

            this.particles.push({
                position,
                velocity,
                bestPosition: [...position],
                bestFitness: -Infinity
            });
        }

        this.globalBest = null;
        this.globalBestFitness = -Infinity;
    }

    // Run PSO optimization
    async particleSwarmOptimize(dimensions, bounds, fitnessFunction) {
        console.log('\n🔮 Starting Particle Swarm Optimization...');

        this.initializeParticles(dimensions, bounds);
        const iterations = 100;

        for (let iter = 0; iter < iterations; iter++) {
            for (const particle of this.particles) {
                // Evaluate fitness
                const fitness = fitnessFunction(particle.position);

                // Update personal best
                if (fitness > particle.bestFitness) {
                    particle.bestFitness = fitness;
                    particle.bestPosition = [...particle.position];
                }

                // Update global best
                if (fitness > this.globalBestFitness) {
                    this.globalBestFitness = fitness;
                    this.globalBest = [...particle.position];
                }
            }

            // Update velocities and positions
            for (const particle of this.particles) {
                for (let d = 0; d < dimensions; d++) {
                    const r1 = Math.random();
                    const r2 = Math.random();

                    // Velocity update
                    particle.velocity[d] =
                        this.config.inertia * particle.velocity[d] +
                        this.config.cognitive * r1 * (particle.bestPosition[d] - particle.position[d]) +
                        this.config.social * r2 * (this.globalBest[d] - particle.position[d]);

                    // Position update
                    particle.position[d] += particle.velocity[d];

                    // Clamp to bounds
                    particle.position[d] = Math.max(bounds[d].min,
                        Math.min(bounds[d].max, particle.position[d]));
                }
            }

            if (iter % 20 === 0) {
                console.log(`   Iteration ${iter}: Best fitness = ${this.globalBestFitness.toFixed(4)}`);
            }
        }

        console.log(`   ✅ PSO complete. Best fitness: ${this.globalBestFitness.toFixed(4)}`);
        return { position: this.globalBest, fitness: this.globalBestFitness };
    }

    // ═══════════════════════════════════════════════════════════════
    // TRADING APPLICATIONS
    // ═══════════════════════════════════════════════════════════════

    // Find optimal trade entry/exit using swarm
    async optimizeTradePoints(priceData) {
        console.log('\n🐜 Swarm optimizing trade entry/exit points...');

        // Use PSO to find optimal RSI thresholds
        const bounds = [
            { min: 20, max: 40 },  // Buy RSI threshold
            { min: 60, max: 80 },  // Sell RSI threshold
            { min: 1, max: 10 },   // Stop loss %
            { min: 2, max: 20 }    // Take profit %
        ];

        const fitnessFunction = (params) => {
            // Simulate trading with these parameters
            const [buyRsi, sellRsi, stopLoss, takeProfit] = params;

            let balance = 1000;
            let position = 0;
            let wins = 0;
            let trades = 0;

            for (let i = 50; i < priceData.length; i++) {
                const price = priceData[i];
                const rsi = this.calculateRSI(priceData.slice(i - 14, i));

                if (position === 0 && rsi < buyRsi) {
                    // Buy
                    position = balance / price;
                    balance = 0;
                } else if (position > 0) {
                    const pnl = (price - priceData[i - 1]) / priceData[i - 1] * 100;

                    if (pnl >= takeProfit || pnl <= -stopLoss || rsi > sellRsi) {
                        // Sell
                        balance = position * price;
                        if (balance > 1000) wins++;
                        trades++;
                        position = 0;
                    }
                }
            }

            if (position > 0) balance = position * priceData[priceData.length - 1];

            return (balance - 1000) / 1000 + (trades > 0 ? wins / trades : 0);
        };

        const result = await this.particleSwarmOptimize(4, bounds, fitnessFunction);

        return {
            buyRsiThreshold: result.position[0].toFixed(1),
            sellRsiThreshold: result.position[1].toFixed(1),
            stopLossPercent: result.position[2].toFixed(1),
            takeProfitPercent: result.position[3].toFixed(1),
            fitness: result.fitness
        };
    }

    calculateRSI(prices) {
        if (prices.length < 2) return 50;

        let gains = 0, losses = 0;
        for (let i = 1; i < prices.length; i++) {
            const change = prices[i] - prices[i - 1];
            if (change > 0) gains += change;
            else losses -= change;
        }

        const rs = gains / (losses || 1);
        return 100 - (100 / (1 + rs));
    }

    getStats() {
        return {
            pheromoneNodes: Object.keys(this.pheromones).length,
            particleCount: this.particles.length,
            globalBestFitness: this.globalBestFitness
        };
    }
}

module.exports = SwarmIntelligence;
