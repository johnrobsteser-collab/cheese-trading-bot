const fetch = require('node-fetch');

const API_URL = 'http://localhost:3500';
const WALLET = '0x9a4E604Ccef19f1ab9A4509dccB2F00D244d394E';

async function audit() {
    console.log(`🔍 Auditing Wallet: ${WALLET}`);
    console.log(`⏳ Fetching balances from Local Server...`);

    try {
        const res = await fetch(`${API_URL}/api/wallet/balances/${WALLET}`);
        const data = await res.json();

        if (data.error) {
            console.error('❌ API Error:', data.error);
            return;
        }

        console.log('\n📊 WALLET ASSETS REPORT');
        console.log('=======================');
        console.log(`💰 Total Equity: $${data.totalFormatted}`);
        console.log('-----------------------');

        data.balances.forEach(b => {
            if (parseFloat(b.balance) > 0) {
                console.log(`- ${b.symbol} (${b.network}): ${parseFloat(b.balance).toFixed(6)} | $${b.usdFormatted}`);
            }
        });
        console.log('=======================\n');

    } catch (e) {
        console.error('❌ Connection Failed:', e.message);
        console.log('Ensure server.js is running!');
    }
}

audit();
