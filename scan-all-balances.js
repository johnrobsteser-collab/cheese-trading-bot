// COMPLETE WALLET BALANCE SCANNER - Including ALL Tokens
const { ethers } = require('ethers');

const WALLET = '0x9a4E604Ccef19f1ab9A4509dccB2F00D244d394E';
const BSC_RPC = 'https://bsc-dataseed1.binance.org';

const ERC20_ABI = [
    'function balanceOf(address) view returns (uint256)',
    'function decimals() view returns (uint8)',
    'function symbol() view returns (string)',
    'function name() view returns (string)'
];

async function scanAllBalances() {
    const provider = new ethers.JsonRpcProvider(BSC_RPC);

    console.log('🔍 MICROSCOPIC WALLET SCAN\n');
    console.log('Wallet:', WALLET);
    console.log('═══════════════════════════════════════════\n');

    let totalValue = 0;

    // 1. BNB Balance
    const bnbBalance = await provider.getBalance(WALLET);
    const bnbVal = parseFloat(ethers.formatEther(bnbBalance)) * 853;
    console.log('💰 BNB:');
    console.log(`   Balance: ${ethers.formatEther(bnbBalance)} BNB`);
    console.log(`   Value: $${bnbVal.toFixed(2)}\n`);
    totalValue += bnbVal;

    // 2. USDT (BSC)
    const USDT = '0x55d398326f99059fF775485246999027B3197955';
    const usdtContract = new ethers.Contract(USDT, ERC20_ABI, provider);
    const usdtBalance = await usdtContract.balanceOf(WALLET);
    const usdtVal = parseFloat(ethers.formatUnits(usdtBalance, 6));  // USDT = 6 decimals
    console.log('💵 USDT (BEP-20):');
    console.log(`   Balance: ${usdtVal.toFixed(4)} USDT`);
    console.log(`   Value: $${usdtVal.toFixed(2)}\n`);
    totalValue += usdtVal;

    // 3. BTCB (Bitcoin BEP-20)
    const BTCB = '0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c';
    try {
        const btcbContract = new ethers.Contract(BTCB, ERC20_ABI, provider);
        const btcbBalance = await btcbContract.balanceOf(WALLET);
        const btcbAmount = parseFloat(ethers.formatUnits(btcbBalance, 18));
        const btcbVal = btcbAmount * 95000; // ~$95k per BTC
        console.log('🪙 BTCB (Bitcoin BEP-20):');
        console.log(`   Balance: ${btcbAmount.toFixed(8)} BTCB`);
        console.log(`   Value: $${btcbVal.toFixed(2)}\n`);
        totalValue += btcbVal;
    } catch (e) {
        console.log('🪙 BTCB: No balance\n');
    }

    // 4. ETH (Binance-Peg)
    const ETH = '0x2170Ed0880ac9A755fd29B2688956BD959F933F8';
    const ethContract = new ethers.Contract(ETH, ERC20_ABI, provider);
    const ethBalance = await ethContract.balanceOf(WALLET);
    const ethAmount = parseFloat(ethers.formatEther(ethBalance));
    const ethVal = ethAmount * 2974;
    console.log('💎 ETH (BEP-20):');
    console.log(`   Balance: ${ethAmount.toFixed(6)} ETH`);
    console.log(`   Value: $${ethVal.toFixed(2)}\n`);
    totalValue += ethVal;

    // 5. BUSD (if any)
    const BUSD = '0xe9e7CEA3DedcA5984780Bafc599bD69ADd087D56';
    try {
        const busdContract = new ethers.Contract(BUSD, ERC20_ABI, provider);
        const busdBalance = await busdContract.balanceOf(WALLET);
        const busdVal = parseFloat(ethers.formatUnits(busdBalance, 18));  // BUSD = 18 (correct)
        if (busdVal > 0.01) {
            console.log('💵 BUSD (BEP-20):');
            console.log(`   Balance: ${busdVal.toFixed(4)} BUSD`);
            console.log(`   Value: $${busdVal.toFixed(2)}\n`);
            totalValue += busdVal;
        }
    } catch (e) {
        // No BUSD
    }

    // 6. USDC (if any)
    const USDC = '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d';
    try {
        const usdcContract = new ethers.Contract(USDC, ERC20_ABI, provider);
        const usdcBalance = await usdcContract.balanceOf(WALLET);
        const usdcVal = parseFloat(ethers.formatUnits(usdcBalance, 6));  // USDC = 6 decimals
        if (usdcVal > 0.01) {
            console.log('💵 USDC (BEP-20):');
            console.log(`   Balance: ${usdcVal.toFixed(4)} USDC`);
            console.log(`   Value: $${usdcVal.toFixed(2)}\n`);
            totalValue += usdcVal;
        }
    } catch (e) {
        // No USDC
    }

    console.log('═══════════════════════════════════════════');
    console.log(`💰 TOTAL PORTFOLIO VALUE: $${totalValue.toFixed(2)}`);
    console.log('═══════════════════════════════════════════\n');

    // Return breakdown for trading decisions
    return {
        bnb: parseFloat(ethers.formatEther(bnbBalance)),
        usdt: usdtVal,
        eth: ethAmount,
        total: totalValue
    };
}

scanAllBalances().catch(console.error);
