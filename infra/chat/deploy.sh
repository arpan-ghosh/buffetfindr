#!/usr/bin/env bash
# Creates the Azure resources in main.bicep. For the subscription's owner to run, signed in
# with `az login` as someone who may assign roles (not the service principal in ~/Code/.env).
# It shows what will change and asks before doing it.
#
#   AZURE_SUBSCRIPTION_ID=… ALERT_EMAIL=… ACCOUNT_NAME=buffetfindr-chat-xyz infra/chat/deploy.sh
#
# Optional: MODEL=gpt-6-luna  CREATE_BUDGET=true (not on sponsorship subscriptions)
set -euo pipefail
cd "$(dirname "$0")"

: "${AZURE_SUBSCRIPTION_ID:?the subscription that holds the credits}"
: "${ALERT_EMAIL:?where cost alerts go}"
: "${ACCOUNT_NAME:?a globally unique name for the model resource}"
RESOURCE_GROUP="${RESOURCE_GROUP:-buffetfindr-chat}"
LOCATION="${LOCATION:-eastus2}"

if [ "$(az account show --query id -o tsv)" != "$AZURE_SUBSCRIPTION_ID" ]; then
  echo "az is using a different subscription. Run: az account set --subscription <id>" >&2
  exit 1
fi

echo "Offer type of this subscription (Sponsored_2016-01-01 has no budgets and bills once credits end):"
az rest --method get --url "/subscriptions/$AZURE_SUBSCRIPTION_ID?api-version=2022-12-01" \
  --query subscriptionPolicies -o json

read -r -p "Create resource group $RESOURCE_GROUP and deploy main.bicep into it? [y/N] " answer
[ "$answer" = "y" ] || exit 1

az group create --name "$RESOURCE_GROUP" --location "$LOCATION" --output none
az deployment group create \
  --resource-group "$RESOURCE_GROUP" \
  --name buffetfindr-chat \
  --template-file main.bicep \
  --parameters accountName="$ACCOUNT_NAME" alertEmail="$ALERT_EMAIL" location="$LOCATION" \
    modelName="${MODEL:-gpt-oss-120b}" createBudget="${CREATE_BUDGET:-false}" \
  --confirm-with-what-if \
  --query properties.outputs -o json

echo "Set those four values, and NEXT_PUBLIC_CHAT_ENABLED=1, in the Vercel project (Production)."
