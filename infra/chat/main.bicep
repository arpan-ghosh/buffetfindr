// Azure for the website's chat: one model deployment, the identity the website signs in as,
// and cost alerts. NOT APPLIED. Review, then deploy with deploy.sh.
targetScope = 'resourceGroup'

@description('Globally unique. The endpoint becomes https://<name>.openai.azure.com')
param accountName string

param location string = 'eastus2'

@allowed(['gpt-oss-120b', 'gpt-6-luna'])
param modelName string = 'gpt-oss-120b'

@description('Thousands of tokens per minute. A hard ceiling that holds even if the app misbehaves.')
@minValue(1)
@maxValue(50)
param capacity int = 20

param alertEmail string

param vercelTeamSlug string = 'arpan-ghoshs-projects-d7c4c085'
param vercelProject string = 'buffetfindr'

@description('Alert above this many tokens in 24 hours. The app cap of 200 calls a day is roughly 500,000.')
param dailyTokenAlert int = 250000
param hourlyRequestAlert int = 100

@description('Azure budgets are not supported on Microsoft Azure Sponsorship subscriptions (MS-AZR-0036P). Set true only on a supported offer.')
param createBudget bool = false
param monthlyBudget int = 10
param budgetStart string = utcNow('yyyy-MM-01')

var model = modelName == 'gpt-oss-120b' ? { format: 'OpenAI-OSS', version: '1' } : { format: 'OpenAI', version: '2026-09-22' }

// "Cognitive Services OpenAI User" for OpenAI-format models, "Cognitive Services User" for others.
// Either is held on this one account only, and the account accepts no API keys.
var roleId = model.format == 'OpenAI' ? '5e0bd9bd-7b93-4f28-af87-19fc36ad61bd' : 'a97b65f3-24c7-4388-baec-2e87135dc908'

resource account 'Microsoft.CognitiveServices/accounts@2025-06-01' = {
  name: accountName
  location: location
  kind: 'AIServices'
  sku: { name: 'S0' }
  identity: { type: 'SystemAssigned' }
  properties: {
    customSubDomainName: accountName
    disableLocalAuth: true // no API keys, Microsoft Entra sign-in only
    allowProjectManagement: true
    publicNetworkAccess: 'Enabled' // Vercel functions call it over the internet
  }
}

// gpt-oss can only be deployed to an account that has a Foundry project.
resource project 'Microsoft.CognitiveServices/accounts/projects@2025-06-01' = {
  parent: account
  name: 'chat'
  location: location
  identity: { type: 'SystemAssigned' }
  properties: {}
}

resource deployment 'Microsoft.CognitiveServices/accounts/deployments@2025-06-01' = {
  parent: account
  name: modelName
  sku: { name: 'GlobalStandard', capacity: capacity }
  properties: {
    model: { format: model.format, name: modelName, version: model.version }
    versionUpgradeOption: 'NoAutoUpgrade'
  }
  dependsOn: [project]
}

resource identity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: '${accountName}-website'
  location: location
}

// Only production deployments of this one Vercel project can sign in as the identity.
resource trust 'Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2023-01-31' = {
  parent: identity
  name: 'vercel-production'
  properties: {
    issuer: 'https://oidc.vercel.com/${vercelTeamSlug}'
    subject: 'owner:${vercelTeamSlug}:project:${vercelProject}:environment:production'
    audiences: ['https://vercel.com/${vercelTeamSlug}']
  }
}

resource canCallModel 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  scope: account
  name: guid(account.id, identity.id, roleId)
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roleId)
    principalId: identity.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

// ── Alerts ───────────────────────────────────────────────────────────────────
// Metric alerts work on every subscription type, so they are the alerting to rely on.

resource email 'Microsoft.Insights/actionGroups@2023-01-01' = {
  name: '${accountName}-email'
  location: 'global'
  properties: {
    groupShortName: 'chatcost'
    enabled: true
    emailReceivers: [{ name: 'owner', emailAddress: alertEmail, useCommonAlertSchema: true }]
  }
}

var alerts = [
  { name: 'tokens-per-day', metric: 'TotalTokens', threshold: dailyTokenAlert, window: 'P1D', every: 'PT1H' }
  { name: 'requests-per-hour', metric: 'ModelRequests', threshold: hourlyRequestAlert, window: 'PT1H', every: 'PT15M' }
]

resource usage 'Microsoft.Insights/metricAlerts@2018-03-01' = [
  for alert in alerts: {
    name: '${accountName}-${alert.name}'
    location: 'global'
    properties: {
      description: 'The website chat is using the model more than expected.'
      severity: 2
      enabled: true
      scopes: [account.id]
      windowSize: alert.window
      evaluationFrequency: alert.every
      criteria: {
        'odata.type': 'Microsoft.Azure.Monitor.SingleResourceMultipleMetricCriteria'
        allOf: [
          {
            criterionType: 'StaticThresholdCriterion'
            name: alert.name
            metricNamespace: 'Microsoft.CognitiveServices/accounts'
            metricName: alert.metric
            operator: 'GreaterThan'
            threshold: alert.threshold
            timeAggregation: 'Total'
          }
        ]
      }
      actions: [{ actionGroupId: email.id }]
    }
    dependsOn: [deployment]
  }
]

resource budget 'Microsoft.Consumption/budgets@2023-05-01' = if (createBudget) {
  name: '${accountName}-monthly'
  properties: {
    category: 'Cost'
    amount: monthlyBudget
    timeGrain: 'Monthly'
    timePeriod: { startDate: budgetStart }
    notifications: {
      half: { enabled: true, operator: 'GreaterThanOrEqualTo', threshold: 50, contactEmails: [alertEmail] }
      most: { enabled: true, operator: 'GreaterThanOrEqualTo', threshold: 80, contactEmails: [alertEmail] }
      all: { enabled: true, operator: 'GreaterThanOrEqualTo', threshold: 100, contactEmails: [alertEmail] }
    }
  }
}

output CHAT_AZURE_ENDPOINT string = 'https://${accountName}.openai.azure.com'
output CHAT_AZURE_DEPLOYMENT string = deployment.name
output CHAT_AZURE_TENANT_ID string = tenant().tenantId
output CHAT_AZURE_CLIENT_ID string = identity.properties.clientId
