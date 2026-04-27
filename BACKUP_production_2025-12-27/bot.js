/**
 * =============================================================================
 * PRODUCTION MULTI-TOKEN TRADING BOT v2.0
 * =============================================================================
 * 
 * Features:
 * - 12 verified tokens with liquidity
 * - Gas-aware trading (only trades if profit > gas)
 * - 2% slippage protection on all trades
 * - Take profit at +0.5%
 * - Stop loss at -1%
 * - Execution lock prevents overlapping trades
 * - Trade logging to file
 * 
 * Bugs Fixed:
 * - #49: Router needs 18 decimals for all tokens
 * - #50: BSC USDT uses 18 decimals
 */

const { ethers } = require('ethers');
const fs = require('fs');
const config = require('./config');

// Setup provider and wallet
const provider = new ethers.JsonRpcProvider(
    config.RPC_URLS[Math.floor(Math.random() * config.RPC_URLS.length)]
);
const wallet = new ethers.Wallet(config.WALLET_KEY, provider);

// ABIs
const ROUTER_ABI = [
    'function swapExactTokensForTokens(uint amountIn, uint amountOutMin, address[] calldata path, address to, uint deadline) external returns (uint[] memory amounts)',
    'function getAmountsOut(uint amountIn, address[] memory path) public view returns (uint[] memory amounts)'
];

const ERC20_ABI = [
    'function balanceOf(address account) view returns (uint256)',
    'function approve(address spender, uint256 amount) external returns (bool)',
    'function allowance(address owner, address spender) view returns (uint256)'
];

// State
let positions = {};
let isExecuting = false;
let tradeCount = 0;
let profitTotal = 0;

// Logging
function log(message, type = 'INFO') {
    const timestamp = new Date().toISOString();
    const logLine = `[${timestamp}] [${type}] ${message}`;
    console.log(logLine);

    // Also log to file
    fs.appendFileSync('trades.log', logLine + '\n', { flag: 'a' });
}

async function getCurrentGasCost() {
    try {
        const feeData = await provider.getFeeData();
        const gasPrice = feeData.gasPrice;
        const swapGas = BigInt(config.SWAP_GAS_LIMIT);
        const gasCostBNB = parseFloat(ethers.formatUnits(gasPrice * swapGas, 18));
        const bnbPrice = 840;  // Approximate BNB price
        return gasCostBNB * bnbPrice;
    } catch (err) {
        return 0.02;  // Default estimate
    }
}

async function getPrice(tokenSymbol) {
    try {
        const token = config.TOKENS[tokenSymbol];
        if (!token || !token.enabled) return null;

        const router = new ethers.Contract(config.PANCAKE_ROUTER, ROUTER_ABI, provider);
        const path = [config.USDT, token.address];
        const amountIn = ethers.parseUnits('100', 18);  // $100 query
        const amounts = await router.getAmountsOut(amountIn, path);
        const tokenAmount = parseFloat(ethers.formatUnits(amounts[1], token.decimals));

        if (tokenAmount < 0.0000001) return null;  // No liquidity
        return 100 / tokenAmount;
    } catch (err) {
        return null;
    }
}

async function getUSDTBalance() {
    const usdtContract = new ethers.Contract(config.USDT, ERC20_ABI, provider);
    const balance = await usdtContract.balanceOf(wallet.address);
    return parseFloat(ethers.formatUnits(balance, 18));
}

async function getTokenBalance(tokenSymbol) {
    const token = config.TOKENS[tokenSymbol];
    if (!token) return 0;

    const tokenContract = new ethers.Contract(token.address, ERC20_ABI, provider);
    const balance = await tokenContract.balanceOf(wallet.address);
    return parseFloat(ethers.formatUnits(balance, token.decimals));
}

async function buyToken(tokenSymbol) {
    const token = config.TOKENS[tokenSymbol];
    if (!token) return false;

    try {
        // Check gas cost
        const gasCost = await getCurrentGasCost();
        if (gasCost > config.MAX_GAS_USD) {
            log(`Gas too high: $${gasCost.toFixed(3)}`, 'WARN');
            return false;
        }

        const currentPrice = await getPrice(tokenSymbol);
        if (!currentPrice) return false;

        const usdtBalance = await getUSDTBalance();
        if (usdtBalance < config.TRADE_SIZE_USD + 5) {
            log(`Insufficient USDT: $${usdtBalance.toFixed(2)}`, 'WARN');
            return false;
        }

        // Check profit potential
        const expectedProfit = config.TRADE_SIZE_USD * (config.TAKE_PROFIT_PERCENT / 100);
        const netProfit = expectedProfit - gasCost * 2;
        if (netProfit < config.MIN_PROFIT_USD) {
            log(`Profit < gas: $${netProfit.toFixed(3)}`, 'WARN');
            return false;
        }

        // Approve USDT
        const usdtContract = new ethers.Contract(config.USDT, ERC20_ABI, wallet);
        const allowance = await usdtContract.allowance(wallet.address, config.PANCAKE_ROUTER);
        const requiredAmount = ethers.parseUnits(config.TRADE_SIZE_USD.toString(), 18);

        if (allowance < requiredAmount) {
            log(`Approving USDT...`, 'INFO');
            const approveTx = await usdtContract.approve(config.PANCAKE_ROUTER, ethers.MaxUint256, { gasLimit: config.APPROVE_GAS_LIMIT });
            await approveTx.wait();
        }

        // Execute swap with slippage protection
        const router = new ethers.Contract(config.PANCAKE_ROUTER, ROUTER_ABI, wallet);
        const path = [config.USDT, token.address];
        const amountIn = ethers.parseUnits(config.TRADE_SIZE_USD.toString(), 18);
        const deadline = Math.floor(Date.now() / 1000) + 60 * config.DEADLINE_MINUTES;

        const expectedAmounts = await router.getAmountsOut(amountIn, path);
        const expectedOut = expectedAmounts[1];
        const minOut = (expectedOut * BigInt(100 - config.SLIPPAGE_PERCENT)) / 100n;

        log(`Buying ${tokenSymbol}...`, 'TRADE');
        const swapTx = await router.swapExactTokensForTokens(amountIn, minOut, path, wallet.address, deadline, { gasLimit: config.SWAP_GAS_LIMIT });
        await swapTx.wait();

        log(`✅ BUY ${tokenSymbol} @ $${currentPrice.toFixed(2)} | TX: ${swapTx.hash.substring(0, 20)}...`, 'SUCCESS');

        // Record position
        positions[tokenSymbol] = {
            entryPrice: currentPrice,
            size: config.TRADE_SIZE_USD,
            openedAt: Date.now()
        };

        tradeCount++;
        return true;
    } catch (err) {
        log(`BUY ${tokenSymbol} FAILED: ${err.message.substring(0, 50)}`, 'ERROR');
        return false;
    }
}

async function sellToken(tokenSymbol) {
    const token = config.TOKENS[tokenSymbol];
    if (!token) return false;

    try {
        const balance = await getTokenBalance(tokenSymbol);
        if (balance < 0.0001) {
            log(`No ${tokenSymbol} to sell`, 'WARN');
            return false;
        }

        const currentPrice = await getPrice(tokenSymbol);

        // Approve token
        const tokenContract = new ethers.Contract(token.address, ERC20_ABI, wallet);
        const amount = ethers.parseUnits(balance.toString(), token.decimals);
        const allowance = await tokenContract.allowance(wallet.address, config.PANCAKE_ROUTER);

        if (allowance < amount) {
            log(`Approving ${tokenSymbol}...`, 'INFO');
            const approveTx = await tokenContract.approve(config.PANCAKE_ROUTER, ethers.MaxUint256, { gasLimit: config.APPROVE_GAS_LIMIT });
            await approveTx.wait();
        }

        // Execute swap with slippage protection
        const router = new ethers.Contract(config.PANCAKE_ROUTER, ROUTER_ABI, wallet);
        const path = [token.address, config.USDT];
        const deadline = Math.floor(Date.now() / 1000) + 60 * config.DEADLINE_MINUTES;

        const expectedAmounts = await router.getAmountsOut(amount, path);
        const expectedUSDT = expectedAmounts[1];
        const minOut = (expectedUSDT * BigInt(100 - config.SLIPPAGE_PERCENT)) / 100n;

        log(`Selling ${tokenSymbol}...`, 'TRADE');
        const swapTx = await router.swapExactTokensForTokens(amount, minOut, path, wallet.address, deadline, { gasLimit: config.SWAP_GAS_LIMIT });
        await swapTx.wait();

        // Calculate profit
        const pos = positions[tokenSymbol];
        const profit = pos ? (currentPrice - pos.entryPrice) / pos.entryPrice * pos.size : 0;
        profitTotal += profit;

        log(`✅ SELL ${tokenSymbol} @ $${currentPrice?.toFixed(2)} | Profit: $${profit.toFixed(2)} | TX: ${swapTx.hash.substring(0, 20)}...`, 'SUCCESS');

        // Clear position
        delete positions[tokenSymbol];

        tradeCount++;
        return true;
    } catch (err) {
        log(`SELL ${tokenSymbol} FAILED: ${err.message.substring(0, 50)}`, 'ERROR');
        return false;
    }
}

async function checkAllPositions() {
    if (isExecuting) {
        console.log('⏳ Still executing...');
        return;
    }
    isExecuting = true;

    try {
        console.log(`\n${'='.repeat(60)}`);
        console.log(`⏰ ${new Date().toLocaleTimeString()} | SCANNING ${Object.keys(config.TOKENS).length} TOKENS`);

        const usdtBalance = await getUSDTBalance();
        console.log(`💵 USDT: $${usdtBalance.toFixed(2)} | Trades: ${tradeCount} | Total Profit: $${profitTotal.toFixed(2)}`);

        // Check each token
        for (const tokenSymbol of Object.keys(config.TOKENS)) {
            if (!config.TOKENS[tokenSymbol].enabled) continue;

            const price = await getPrice(tokenSymbol);
            if (!price) continue;

            const balance = await getTokenBalance(tokenSymbol);
            const hasPosition = balance > 0.0001;

            if (hasPosition) {
                // Check existing position
                if (!positions[tokenSymbol]) {
                    positions[tokenSymbol] = {
                        entryPrice: price,
                        size: balance * price,
                        openedAt: Date.now()
                    };
                }

                const pos = positions[tokenSymbol];
                const priceChange = ((price - pos.entryPrice) / pos.entryPrice) * 100;
                const holdTime = (Date.now() - pos.openedAt) / 60000;

                console.log(`📊 ${tokenSymbol}: $${price.toFixed(2)} | ${priceChange >= 0 ? '+' : ''}${priceChange.toFixed(2)}% | ${holdTime.toFixed(0)}m`);

                if (priceChange >= config.TAKE_PROFIT_PERCENT) {
                    log(`🎯 TAKE PROFIT ${tokenSymbol} at +${priceChange.toFixed(2)}%`, 'SIGNAL');
                    await sellToken(tokenSymbol);
                } else if (priceChange <= config.STOP_LOSS_PERCENT) {
                    log(`🛑 STOP LOSS ${tokenSymbol} at ${priceChange.toFixed(2)}%`, 'SIGNAL');
                    await sellToken(tokenSymbol);
                }
            }
        }

        // If no positions and have USDT, buy first available token
        const activePositions = Object.keys(positions).length;
        if (activePositions === 0 && usdtBalance >= config.TRADE_SIZE_USD + 10) {
            log('No positions - buying WBNB (best liquidity)...', 'INFO');
            await buyToken('WBNB');
        }

    } catch (err) {
        log(`Check error: ${err.message}`, 'ERROR');
    }

    isExecuting = false;
}

// MAIN
(async () => {
    console.log('='.repeat(60));
    console.log('🚀 PRODUCTION MULTI-TOKEN TRADING BOT v2.0');
    console.log('='.repeat(60));
    console.log(`📍 Wallet: ${wallet.address}`);
    console.log(`💰 Trade size: $${config.TRADE_SIZE_USD}`);
    console.log(`🎯 Take profit: +${config.TAKE_PROFIT_PERCENT}%`);
    console.log(`🛑 Stop loss: ${config.STOP_LOSS_PERCENT}%`);
    console.log(`📊 Tokens: ${Object.keys(config.TOKENS).length}`);
    console.log(`⏱️ Check interval: ${config.CHECK_INTERVAL_MS / 1000}s`);
    console.log('='.repeat(60));

    const gasCost = await getCurrentGasCost();
    log(`Current gas cost: $${gasCost.toFixed(4)}`, 'INFO');

    await checkAllPositions();
    setInterval(checkAllPositions, config.CHECK_INTERVAL_MS);
})().catch(err => {
    log(`FATAL: ${err.message}`, 'FATAL');
    process.exit(1);
});
