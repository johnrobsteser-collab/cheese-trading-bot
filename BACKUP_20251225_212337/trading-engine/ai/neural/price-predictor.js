/**
 * CHEESE Trading Bot - Neural Network Price Prediction
 * Uses TensorFlow.js for LSTM-based price forecasting
 * 
 * Author: Robert Terre
 * © 2025 All Rights Reserved
 */

let tf = null;
let tfAvailable = false;

try {
    tf = require('@tensorflow/tfjs-node');
    tfAvailable = true;
    console.log('🧠 TensorFlow.js loaded (native)');
} catch (e) {
    try {
        tf = require('@tensorflow/tfjs');
        tfAvailable = true;
        console.log('🧠 TensorFlow.js loaded (pure JS)');
    } catch (e2) {
        console.log('⚠️ TensorFlow.js not available - neural predictions disabled');
        tfAvailable = false;
    }
}

class NeuralPricePredictor {
    constructor(config = {}) {
        this.lookback = config.lookback || 60; // 60 data points for prediction
        this.epochs = config.epochs || 50;
        this.batchSize = config.batchSize || 32;
        this.model = null;
        this.isTraining = false;
        this.priceHistory = [];
        this.scalingParams = { min: 0, max: 1 };
    }

    // Build LSTM model architecture
    buildModel() {
        this.model = tf.sequential();

        // LSTM Layer 1
        this.model.add(tf.layers.lstm({
            units: 50,
            returnSequences: true,
            inputShape: [this.lookback, 5] // [open, high, low, close, volume]
        }));

        // Dropout for regularization
        this.model.add(tf.layers.dropout({ rate: 0.2 }));

        // LSTM Layer 2
        this.model.add(tf.layers.lstm({
            units: 50,
            returnSequences: false
        }));

        // Dropout
        this.model.add(tf.layers.dropout({ rate: 0.2 }));

        // Dense layers
        this.model.add(tf.layers.dense({ units: 25, activation: 'relu' }));
        this.model.add(tf.layers.dense({ units: 1 })); // Output: predicted price

        // Compile
        this.model.compile({
            optimizer: tf.train.adam(0.001),
            loss: 'meanSquaredError',
            metrics: ['mse']
        });

        console.log('🧠 Neural Network model built successfully');
        return this.model;
    }

    // Normalize data to 0-1 range
    normalize(data) {
        const min = Math.min(...data);
        const max = Math.max(...data);
        this.scalingParams = { min, max };
        return data.map(x => (x - min) / (max - min));
    }

    // Denormalize prediction back to original scale
    denormalize(value) {
        const { min, max } = this.scalingParams;
        return value * (max - min) + min;
    }

    // Prepare training data from candlestick data
    prepareData(candlesticks) {
        if (candlesticks.length < this.lookback + 1) {
            console.log(`Need at least ${this.lookback + 1} data points, have ${candlesticks.length}`);
            return null;
        }

        const X = [];
        const y = [];

        // Normalize each feature
        const closes = candlesticks.map(c => c.close);
        const normalizedCloses = this.normalize(closes);

        for (let i = this.lookback; i < candlesticks.length; i++) {
            const window = [];
            for (let j = i - this.lookback; j < i; j++) {
                const c = candlesticks[j];
                window.push([
                    c.open / c.close,      // Normalized open
                    c.high / c.close,      // Normalized high
                    c.low / c.close,       // Normalized low
                    normalizedCloses[j],   // Normalized close
                    Math.log1p(c.volume)   // Log-scaled volume
                ]);
            }
            X.push(window);
            y.push(normalizedCloses[i]);
        }

        return {
            X: tf.tensor3d(X),
            y: tf.tensor2d(y, [y.length, 1])
        };
    }

    // Train the model on historical data
    async train(candlesticks) {
        if (this.isTraining) {
            console.log('⚠️ Training already in progress');
            return;
        }

        console.log('🎓 Starting neural network training...');
        this.isTraining = true;

        try {
            if (!this.model) {
                this.buildModel();
            }

            const data = this.prepareData(candlesticks);
            if (!data) {
                this.isTraining = false;
                return { success: false, error: 'Insufficient data' };
            }

            const history = await this.model.fit(data.X, data.y, {
                epochs: this.epochs,
                batchSize: this.batchSize,
                validationSplit: 0.2,
                callbacks: {
                    onEpochEnd: (epoch, logs) => {
                        if (epoch % 10 === 0) {
                            console.log(`   Epoch ${epoch}: loss = ${logs.loss.toFixed(6)}`);
                        }
                    }
                }
            });

            // Cleanup tensors
            data.X.dispose();
            data.y.dispose();

            console.log('✅ Neural network training complete');
            this.isTraining = false;

            return {
                success: true,
                finalLoss: history.history.loss[history.history.loss.length - 1]
            };
        } catch (error) {
            console.error('❌ Training failed:', error.message);
            this.isTraining = false;
            return { success: false, error: error.message };
        }
    }

    // Predict future price
    async predict(recentCandlesticks) {
        if (!this.model) {
            return { success: false, error: 'Model not trained', prediction: null };
        }

        if (recentCandlesticks.length < this.lookback) {
            return {
                success: false,
                error: `Need ${this.lookback} data points, have ${recentCandlesticks.length}`,
                prediction: null
            };
        }

        try {
            // Prepare input
            const closes = recentCandlesticks.slice(-this.lookback).map(c => c.close);
            const normalizedCloses = this.normalize(closes);

            const inputData = recentCandlesticks.slice(-this.lookback).map((c, i) => [
                c.open / c.close,
                c.high / c.close,
                c.low / c.close,
                normalizedCloses[i],
                Math.log1p(c.volume)
            ]);

            const input = tf.tensor3d([inputData]);
            const predictionTensor = this.model.predict(input);
            const normalizedPrediction = predictionTensor.dataSync()[0];

            // Cleanup
            input.dispose();
            predictionTensor.dispose();

            const prediction = this.denormalize(normalizedPrediction);
            const currentPrice = recentCandlesticks[recentCandlesticks.length - 1].close;
            const priceChange = ((prediction - currentPrice) / currentPrice) * 100;

            // Generate signal
            let signal = 'hold';
            let confidence = Math.min(Math.abs(priceChange) / 5, 1); // 5% = max confidence

            if (priceChange > 1) signal = 'buy';
            else if (priceChange < -1) signal = 'sell';

            return {
                success: true,
                prediction,
                currentPrice,
                priceChange,
                signal,
                confidence,
                reason: `Neural network predicts ${priceChange > 0 ? '+' : ''}${priceChange.toFixed(2)}% price movement`
            };
        } catch (error) {
            console.error('Prediction error:', error.message);
            return { success: false, error: error.message, prediction: null };
        }
    }

    // Save model to file
    async saveModel(path) {
        if (this.model) {
            await this.model.save(`file://${path}`);
            console.log(`💾 Model saved to ${path}`);
        }
    }

    // Load model from file
    async loadModel(path) {
        try {
            this.model = await tf.loadLayersModel(`file://${path}/model.json`);
            this.model.compile({
                optimizer: tf.train.adam(0.001),
                loss: 'meanSquaredError'
            });
            console.log(`📂 Model loaded from ${path}`);
            return true;
        } catch (error) {
            console.log('No saved model found, will train new one');
            return false;
        }
    }
}

module.exports = NeuralPricePredictor;
