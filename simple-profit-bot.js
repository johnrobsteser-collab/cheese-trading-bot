/**
 * SIMPLE PROFITABLE GRID BOT - BNB TRADING
 * 
 * Bug #49 FIXED: Router needs 18 decimals for all tokens
 * Trading BNB (best liquidity on BSC)
 */

const { ethers } = require('ethers');

const WALLET_KEY = '0xf562115796e6ccad75c7c125aad6c1741648634cb1534d8169ba4c47838f1c1c';

// Multiple RPC providers for reliability
const RPC_URLS = [
    'https://bsc-dataseed1.binance.org',
    'https://bsc-dataseed2.binance.org',
    'https://bsc-dataseed3.binance.org',
    'https://bsc-dataseed4.binance.org'
];
const provider = new ethers.JsonRpcProvider(RPC_URLS[Math.floor(Math.random() * RPC_URLS.length)]);
const wallet = new ethers.Wallet(WALLET_KEY, provider);

// CONFIG - AGGRESSIVE SETTINGS FOR FASTER PROFIT
const TRADE_SIZE_USD = 100;
const TAKE_PROFIT_PERCENT = 0.5;    // Take profit at +0.5% (faster, still $0.50 profit after ~$0.03 gas)
const STOP_LOSS_PERCENT = -1.0;     // Cut losses at -1% (tighter, lose less)
const CHECK_INTERVAL = 15000;       // Check every 15 seconds (faster reaction)

// BSC Contracts
const PANCAKE_ROUTER = '0x10ED43C718714eb63d5aA57B78B54704E256024E';
const WBNB = '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c';
const USDT = '0x55d398326f99059fF775485246999027B3197955';

const ROUTER_ABI = [
    'function swapExactTokensForTokens(uint amountIn, uint amountOutMin, address[] calldata path, address to, uint deadline) external returns (uint[] memory amounts)',
    'function getAmountsOut(uint amountIn, address[] memory path) public view returns (uint[] memory amounts)'
];

const ERC20_ABI = [
    'function balanceOf(address account) view returns (uint256)',
    'function approve(address spender, uint256 amount) external returns (bool)',
    'function allowance(address owner, address spender) view returns (uint256)'
];

let position = null;

async function getCurrentPrice() {
    try {
        const router = new ethers.Contract(PANCAKE_ROUTER, ROUTER_ABI, provider);
        const path = [USDT, WBNB];
        const amountIn = ethers.parseUnits('1000', 18); // Router needs 18 decimals!
        const amounts = await router.getAmountsOut(amountIn, path);
        const bnbAmount = parseFloat(ethers.formatUnits(amounts[1], 18));
        return 1000 / bnbAmount;
    } catch (err) {
        console.error('Price error:', err.message);
        return null;
    }
}

async function getBalances() {
    const usdtContract = new ethers.Contract(USDT, ERC20_ABI, provider);
    const bnbContract = new ethers.Contract(WBNB, ERC20_ABI, provider);
    const usdtBal = await usdtContract.balanceOf(wallet.address);
    const bnbBal = await bnbContract.balanceOf(wallet.address);
    return {
        usdt: parseFloat(ethers.formatUnits(usdtBal, 18)),   // BSC USDT = 18 decimals!
        bnb: parseFloat(ethers.formatUnits(bnbBal, 18))
    };
}

async function buyBNB() {
    try {
        const currentPrice = await getCurrentPrice();
        if (!currentPrice) return false;

        const balances = await getBalances();
        if (balances.usdt < TRADE_SIZE_USD + 5) {
            console.log(`❌ Insufficient USDT: $${balances.usdt.toFixed(2)}`);
            return false;
        }

        // Approve USDT
        const usdtContract = new ethers.Contract(USDT, ERC20_ABI, wallet);
        const allowance = await usdtContract.allowance(wallet.address, PANCAKE_ROUTER);
        const requiredAmount = ethers.parseUnits(TRADE_SIZE_USD.toString(), 18);  // BSC USDT = 18 decimals

        if (allowance < requiredAmount) {
            console.log('   Approving USDT...');
            const approveTx = await usdtContract.approve(PANCAKE_ROUTER, ethers.MaxUint256, { gasLimit: 100000 });
            await approveTx.wait();
        }

        // Execute swap
        const router = new ethers.Contract(PANCAKE_ROUTER, ROUTER_ABI, wallet);
        const path = [USDT, WBNB];
        const amountIn = ethers.parseUnits(TRADE_SIZE_USD.toString(), 18);  // BSC USDT = 18 decimals
        const deadline = Math.floor(Date.now() / 1000) + 60 * 20;

        // SLIPPAGE PROTECTION: Use 18 decimals for getAmountsOut
        const amountInForRouter = ethers.parseUnits(TRADE_SIZE_USD.toString(), 18);
        const expectedAmounts = await router.getAmountsOut(amountInForRouter, path);
        const expectedOut = expectedAmounts[1];
        const minOut = (expectedOut * 98n) / 100n;

        console.log('   Executing swap...');
        const swapTx = await router.swapExactTokensForTokens(amountIn, minOut, path, wallet.address, deadline, { gasLimit: 300000 });
        await swapTx.wait();

        console.log(`✅ BUY COMPLETE: ${swapTx.hash}`);
        position = { entryPrice: currentPrice, size: TRADE_SIZE_USD, openedAt: Date.now() };
        return true;
    } catch (err) {
        console.error('❌ BUY FAILED:', err.message);
        return false;
    }
}

async function sellBNB() {
    try {
        const balances = await getBalances();
        if (balances.bnb < 0.001) {
            console.log('❌ No BNB to sell');
            return false;
        }

        // Approve BNB
        const bnbContract = new ethers.Contract(WBNB, ERC20_ABI, wallet);
        const allowance = await bnbContract.allowance(wallet.address, PANCAKE_ROUTER);
        const bnbAmount = ethers.parseUnits(balances.bnb.toString(), 18);

        if (allowance < bnbAmount) {
            console.log('   Approving BNB...');
            const approveTx = await bnbContract.approve(PANCAKE_ROUTER, ethers.MaxUint256, { gasLimit: 100000 });
            await approveTx.wait();
        }

        // Execute swap
        const router = new ethers.Contract(PANCAKE_ROUTER, ROUTER_ABI, wallet);
        const path = [WBNB, USDT];
        const deadline = Math.floor(Date.now() / 1000) + 60 * 20;

        // SLIPPAGE PROTECTION
        const expectedSellAmounts = await router.getAmountsOut(bnbAmount, path);
        const expectedUSDT = expectedSellAmounts[1];
        const minOut = (expectedUSDT * 98n) / 100n;

        console.log(`   Selling ${balances.bnb.toFixed(6)} BNB...`);
        const swapTx = await router.swapExactTokensForTokens(bnbAmount, minOut, path, wallet.address, deadline, { gasLimit: 300000 });
        await swapTx.wait();

        console.log(`✅ SELL COMPLETE: ${swapTx.hash}`);
        position = null;
        return true;
    } catch (err) {
        console.error('❌ SELL FAILED:', err.message);
        return false;
    }
}

async function checkPosition() {
    const currentPrice = await getCurrentPrice();
    if (!currentPrice) return;

    console.log(`\n⏰ ${new Date().toLocaleTimeString()}`);
    console.log(`💰 BNB Price: $${currentPrice.toFixed(2)}`);

    const balances = await getBalances();
    const hasBNB = balances.bnb > 0.001;

    if (position && !hasBNB) {
        console.log('⚠️ Position cleared');
        position = null;
    }

    if (hasBNB && !position) {
        console.log('⚠️ Found BNB - creating position');
        position = { entryPrice: currentPrice, size: balances.bnb * currentPrice, openedAt: Date.now() };
    }

    if (position && hasBNB) {
        const priceChange = ((currentPrice - position.entryPrice) / position.entryPrice) * 100;
        const holdTime = (Date.now() - position.openedAt) / 60000;

        console.log(`📊 Position:`);
        console.log(`   Entry: $${position.entryPrice.toFixed(2)}`);
        console.log(`   Change: ${priceChange >= 0 ? '+' : ''}${priceChange.toFixed(2)}%`);
        console.log(`   Hold time: ${holdTime.toFixed(1)} min`);

        if (priceChange >= TAKE_PROFIT_PERCENT) {
            console.log(`\n🎯 TAKE PROFIT at +${priceChange.toFixed(2)}%`);
            await sellBNB();
        } else if (priceChange <= STOP_LOSS_PERCENT) {
            console.log(`\n🛑 STOP LOSS at ${priceChange.toFixed(2)}%`);
            await sellBNB();
        }
    } else if (!hasBNB) {
        console.log(`💵 USDT: $${balances.usdt.toFixed(2)}`);
        if (balances.usdt >= TRADE_SIZE_USD) {
            console.log(`✅ Ready to buy`);
            await buyBNB();
        }
    }
}

// MAIN
(async () => {
    console.log('💎 SIMPLE PROFITABLE GRID BOT');
    console.log(`Wallet: ${wallet.address}`);
    console.log(`Trade size: $${TRADE_SIZE_USD}`);
    console.log(`Take profit: +${TAKE_PROFIT_PERCENT}%`);
    console.log(`Stop loss: ${STOP_LOSS_PERCENT}%`);
    console.log(`Check interval: ${CHECK_INTERVAL / 1000}s\n`);

    await checkPosition();
    setInterval(checkPosition, CHECK_INTERVAL);
})().catch(err => {
    console.error('FATAL:', err.message);
    process.exit(1);
});
