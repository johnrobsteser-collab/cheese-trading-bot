#!/bin/bash
# Deploy Cheese Trading Bot to VM
# Run from local machine: ./deploy-trading-vm.sh

VM_NAME="cheese-wallet-vm"
ZONE="asia-southeast1-a"
PROJECT_DIR="cheese-trading"
REMOTE_DIR="/home/robertterre/cheese-trading"

echo "🧀 Deploying Cheese Trading Bot to $VM_NAME..."

# Step 1: Create a tarball of the trading project (excluding node_modules)
echo "📦 Creating deployment package..."
cd "$(dirname "$0")/.."
tar --exclude='node_modules' --exclude='.firebase' --exclude='.git' -czf /tmp/cheese-trading.tar.gz -C "$(pwd)" .

# Step 2: Upload to VM
echo "📤 Uploading to VM..."
gcloud compute scp /tmp/cheese-trading.tar.gz $VM_NAME:~ --zone=$ZONE

# Step 3: Extract and install on VM
echo "🔧 Installing on VM..."
gcloud compute ssh $VM_NAME --zone=$ZONE --command="
    mkdir -p $REMOTE_DIR
    cd $REMOTE_DIR
    tar -xzf ~/cheese-trading.tar.gz
    npm install --production
    
    # Setup PM2 for trading bot
    pm2 delete cheese-trading 2>/dev/null || true
    pm2 start server.js --name cheese-trading
    pm2 save
    
    echo '✅ Trading Bot deployed successfully!'
    pm2 list
"

echo ""
echo "🎉 Deployment complete!"
echo "📡 Trading Bot URL: http://$(gcloud compute instances describe $VM_NAME --zone=$ZONE --format='get(networkInterfaces[0].accessConfigs[0].natIP)'):3500"
