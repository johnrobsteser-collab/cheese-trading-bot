/**
 * MULTI-TOKEN PROFIT BOT - 12 TRADING PAIRS
 * 
 * VERIFIED TOKENS WITH LIQUIDITY:
 * 1. BNB   2. ETH   3. BTCB  4. CAKE   5. XRP   6. DOGE
 * 7. DOT  8. LINK  9. LTC   10. MATIC 11. UNI  12. FIL
 * 
 * GAS ANALYSIS:
 * - Current BSC gas: 0.05 Gwei
 * - Swap cost: ~$0.01-0.02
 * - Minimum profit to trade: 0.1% ($0.10 on $100)
 * - Target profit: 0.5% ($0.50 on $100)
 * - Net profit after gas: ~$0.47
 */

const { ethers } = require('ethers');
const config = require('./production/config.js');

// === USE CONFIG FILE VALUES ===
const WALLET_KEY = config.WALLET_KEY;
const RPC_URLS = config.RPC_URLS;
const provider = new ethers.JsonRpcProvider(RPC_URLS[Math.floor(Math.random() * RPC_URLS.length)]);
const wallet = new ethers.Wallet(WALLET_KEY, provider);

// === SCALPING CONFIG (from config.js) ===
const TRADE_SIZE_USD = config.TRADE_SIZE_USD;           // $50 per trade
const TAKE_PROFIT_PERCENT = config.TAKE_PROFIT_PERCENT; // +1.5% profit target (scalping)
const STOP_LOSS_PERCENT = config.STOP_LOSS_PERCENT;     // -1% stop loss
const CHECK_INTERVAL = config.CHECK_INTERVAL_MS;        // 20 seconds per check
const MAX_GAS_USD = config.MAX_GAS_USD;                 // Max $0.05 gas per swap
const MIN_PROFIT_USD = config.MIN_PROFIT_USD;           // Min $0.10 profit after gas

// === CONTRACTS ===
const PANCAKE_ROUTER = '0x10ED43C718714eb63d5aA57B78B54704E256024E';
const USDT = '0x55d398326f99059fF775485246999027B3197955';

// 12 VERIFIED TOKENS WITH LIQUIDITY
const TOKENS = {
    WBNB: { addr: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c', decimals: 18 },
    ETH: { addr: '0x2170Ed0880ac9A755fd29B2688956BD959F933F8', decimals: 18 },
    BTCB: { addr: '0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c', decimals: 18 },
    CAKE: { addr: '0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82', decimals: 18 },
    XRP: { addr: '0x1D2F0da169ceB9fC7B3144628dB156f3F6c60dBE', decimals: 18 },
    DOGE: { addr: '0xbA2aE424d960c26247Dd6c32edC70B295c744C43', decimals: 8 },
    DOT: { addr: '0x7083609fCE4d1d8Dc0C979AAb8c869Ea2C873402', decimals: 18 },
    LINK: { addr: '0xF8A0BF9cF54Bb92F17374d9e9A321E6a111a51bD', decimals: 18 },
    LTC: { addr: '0x4338665CBB7B2485A8855A139b75D5e34AB0DB94', decimals: 18 },
    MATIC: { addr: '0xCC42724C6683B7E57334c4E856f4c9965ED682bD', decimals: 18 },
    UNI: { addr: '0xBf5140A22578168FD562DCcF235E5D43A02ce9B1', decimals: 18 },
    FIL: { addr: '0x0D8Ce2A99Bb6e3B7Db580eD848240e4a0F9aE153', decimals: 18 }
};

const ROUTER_ABI = [
    'function swapExactTokensForTokens(uint amountIn, uint amountOutMin, address[] calldata path, address to, uint deadline) external returns (uint[] memory amounts)',
    'function getAmountsOut(uint amountIn, address[] memory path) public view returns (uint[] memory amounts)'
];

const ERC20_ABI = [
    'function balanceOf(address account) view returns (uint256)',
    'function approve(address spender, uint256 amount) external returns (bool)',
    'function allowance(address owner, address spender) view returns (uint256)'
];

// Track positions for each token
let positions = {};
let isExecuting = false;  // Prevent overlapping executions

async function getCurrentGasCost() {
    try {
        const feeData = await provider.getFeeData();
        const gasPrice = feeData.gasPrice;
        const swapGas = 300000n;
        const gasCostBNB = parseFloat(ethers.formatUnits(gasPrice * swapGas, 18));
        const bnbPrice = 839;  // Approximate
        return gasCostBNB * bnbPrice;
    } catch (err) {
        return 0.02;  // Default ~$0.02
    }
}

async function getPrice(tokenSymbol) {
    try {
        const token = TOKENS[tokenSymbol];
        if (!token) return null;

        const router = new ethers.Contract(PANCAKE_ROUTER, ROUTER_ABI, provider);
        const path = [USDT, token.addr];
        const amountIn = ethers.parseUnits('100', 18);  // $100 query
        const amounts = await router.getAmountsOut(amountIn, path);
        const tokenAmount = parseFloat(ethers.formatUnits(amounts[1], token.decimals));

        if (tokenAmount < 0.0000001) return null;  // No liquidity
        return 100 / tokenAmount;  // Price per token in USD
    } catch (err) {
        return null;
    }
}

async function getUSDTBalance() {
    const usdtContract = new ethers.Contract(USDT, ERC20_ABI, provider);
    const balance = await usdtContract.balanceOf(wallet.address);
    return parseFloat(ethers.formatUnits(balance, 18));
}

async function getTokenBalance(tokenSymbol) {
    const token = TOKENS[tokenSymbol];
    if (!token) return 0;

    const tokenContract = new ethers.Contract(token.addr, ERC20_ABI, provider);
    const balance = await tokenContract.balanceOf(wallet.address);
    return parseFloat(ethers.formatUnits(balance, token.decimals));
}

async function buyToken(tokenSymbol) {
    const token = TOKENS[tokenSymbol];
    if (!token) return false;

    try {
        // Check gas cost first
        const gasCost = await getCurrentGasCost();
        if (gasCost > MAX_GAS_USD) {
            console.log(`   ⚠️ Gas too high: $${gasCost.toFixed(3)}`);
            return false;
        }

        const currentPrice = await getPrice(tokenSymbol);
        if (!currentPrice) return false;

        const usdtBalance = await getUSDTBalance();
        if (usdtBalance < TRADE_SIZE_USD + 5) {
            console.log(`   ❌ Insufficient USDT: $${usdtBalance.toFixed(2)}`);
            return false;
        }

        // Check if profit potential > gas
        const expectedProfit = TRADE_SIZE_USD * (TAKE_PROFIT_PERCENT / 100);
        const netProfit = expectedProfit - gasCost * 2;  // Buy + Sell gas
        if (netProfit < MIN_PROFIT_USD) {
            console.log(`   ⚠️ Profit < gas: $${netProfit.toFixed(3)}`);
            return false;
        }

        // Approve USDT
        const usdtContract = new ethers.Contract(USDT, ERC20_ABI, wallet);
        const allowance = await usdtContract.allowance(wallet.address, PANCAKE_ROUTER);
        const requiredAmount = ethers.parseUnits(TRADE_SIZE_USD.toString(), 18);

        if (allowance < requiredAmount) {
            console.log('   Approving USDT...');
            const approveTx = await usdtContract.approve(PANCAKE_ROUTER, ethers.MaxUint256, { gasLimit: 100000 });
            await approveTx.wait();
        }

        // Execute swap with slippage protection
        const router = new ethers.Contract(PANCAKE_ROUTER, ROUTER_ABI, wallet);
        const path = [USDT, token.addr];
        const amountIn = ethers.parseUnits(TRADE_SIZE_USD.toString(), 18);
        const deadline = Math.floor(Date.now() / 1000) + 60 * 20;

        const expectedAmounts = await router.getAmountsOut(amountIn, path);
        const expectedOut = expectedAmounts[1];
        const minOut = (expectedOut * 98n) / 100n;  // 2% slippage protection

        console.log(`   🔄 Buying ${tokenSymbol}...`);
        const swapTx = await router.swapExactTokensForTokens(amountIn, minOut, path, wallet.address, deadline, { gasLimit: 300000 });
        await swapTx.wait();

        console.log(`   ✅ BUY ${tokenSymbol}: ${swapTx.hash.substring(0, 20)}...`);

        // Record position
        positions[tokenSymbol] = {
            entryPrice: currentPrice,
            size: TRADE_SIZE_USD,
            openedAt: Date.now()
        };

        return true;
    } catch (err) {
        console.error(`   ❌ BUY ${tokenSymbol} FAILED:`, err.message.substring(0, 50));
        return false;
    }
}

async function sellToken(tokenSymbol) {
    const token = TOKENS[tokenSymbol];
    if (!token) return false;

    try {
        const balance = await getTokenBalance(tokenSymbol);
        if (balance < 0.0001) {
            console.log(`   ❌ No ${tokenSymbol} to sell`);
            return false;
        }

        // Approve token
        const tokenContract = new ethers.Contract(token.addr, ERC20_ABI, wallet);
        const amount = ethers.parseUnits(balance.toString(), token.decimals);
        const allowance = await tokenContract.allowance(wallet.address, PANCAKE_ROUTER);

        if (allowance < amount) {
            console.log(`   Approving ${tokenSymbol}...`);
            const approveTx = await tokenContract.approve(PANCAKE_ROUTER, ethers.MaxUint256, { gasLimit: 100000 });
            await approveTx.wait();
        }

        // Execute swap with slippage protection
        const router = new ethers.Contract(PANCAKE_ROUTER, ROUTER_ABI, wallet);
        const path = [token.addr, USDT];
        const deadline = Math.floor(Date.now() / 1000) + 60 * 20;

        const expectedAmounts = await router.getAmountsOut(amount, path);
        const expectedUSDT = expectedAmounts[1];
        const minOut = (expectedUSDT * 98n) / 100n;  // 2% slippage

        console.log(`   🔄 Selling ${tokenSymbol}...`);
        const swapTx = await router.swapExactTokensForTokens(amount, minOut, path, wallet.address, deadline, { gasLimit: 300000 });
        await swapTx.wait();

        console.log(`   ✅ SELL ${tokenSymbol}: ${swapTx.hash.substring(0, 20)}...`);

        // Clear position
        delete positions[tokenSymbol];

        return true;
    } catch (err) {
        console.error(`   ❌ SELL ${tokenSymbol} FAILED:`, err.message.substring(0, 50));
        return false;
    }
}

async function checkAllPositions() {
    if (isExecuting) {
        console.log('⏳ Still executing previous check...');
        return;
    }
    isExecuting = true;

    try {
        console.log(`\n${'='.repeat(50)}`);
        console.log(`⏰ ${new Date().toLocaleTimeString()} | MULTI-TOKEN SCANNER`);

        const usdtBalance = await getUSDTBalance();
        console.log(`💵 USDT: $${usdtBalance.toFixed(2)}`);

        // Check each token
        for (const tokenSymbol of Object.keys(TOKENS)) {
            const price = await getPrice(tokenSymbol);
            if (!price) continue;

            const balance = await getTokenBalance(tokenSymbol);
            const hasPosition = balance > 0.0001;

            if (hasPosition) {
                // Check existing position
                if (!positions[tokenSymbol]) {
                    // Create position from existing balance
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

                if (priceChange >= TAKE_PROFIT_PERCENT) {
                    console.log(`🎯 TAKE PROFIT ${tokenSymbol} at +${priceChange.toFixed(2)}%`);
                    await sellToken(tokenSymbol);
                } else if (priceChange <= STOP_LOSS_PERCENT) {
                    console.log(`🛑 STOP LOSS ${tokenSymbol} at ${priceChange.toFixed(2)}%`);
                    await sellToken(tokenSymbol);
                }
            } else {
                // No position - consider buying
                if (usdtBalance >= TRADE_SIZE_USD + 10) {
                    // Only buy one token per cycle to avoid overlapping trades
                    // Skip for now - will add smarter logic
                }
            }
        }

        // If no positions and have USDT, buy first available token
        const activePositions = Object.keys(positions).length;
        if (activePositions === 0 && usdtBalance >= TRADE_SIZE_USD + 10) {
            console.log('💡 No positions - buying BNB (best liquidity)...');
            await buyToken('WBNB');
        }

    } catch (err) {
        console.error('Check error:', err.message);
    }

    isExecuting = false;
}

// === MAIN ===
(async () => {
    console.log('🚀 MULTI-TOKEN PROFIT BOT');
    console.log(`📍 Wallet: ${wallet.address}`);
    console.log(`💰 Trade size: $${TRADE_SIZE_USD}`);
    console.log(`🎯 Take profit: +${TAKE_PROFIT_PERCENT}%`);
    console.log(`🛑 Stop loss: ${STOP_LOSS_PERCENT}%`);
    console.log(`📊 Tokens: ${Object.keys(TOKENS).length}`);
    console.log(`⏱️ Check interval: ${CHECK_INTERVAL / 1000}s\n`);

    const gasCost = await getCurrentGasCost();
    console.log(`⛽ Current gas cost: $${gasCost.toFixed(4)}`);

    await checkAllPositions();
    setInterval(checkAllPositions, CHECK_INTERVAL);
})().catch(err => {
    console.error('FATAL:', err.message);
    process.exit(1);
});
