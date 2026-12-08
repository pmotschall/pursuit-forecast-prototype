// Azure footprint. Small on purpose: four resources, one identity, no secrets.
//
// THE IMPORTANT PART IS THE IDENTITY MODEL, not the sizing. The Function App gets a
// system-assigned managed identity; that identity is granted Key Vault secret-get
// and is registered as a Dataverse application user on the Integration Service
// role. There is no client secret for Dataverse anywhere in the deployment, which
// removes the commonest cause of a 2am integration outage (an expired secret
// nobody owned) and the commonest audit finding (a secret in app settings).
//
// Secrets that DO exist are the third-party ones -- Workday ISU credentials, the
// Intapp client secret, the HubSpot private-app token -- and they live in Key Vault
// and are read by name at call time. See functions/src/lib/dataverse.ts.
//
// ENTERPRISE TODO
// ---------------
// 1. Private endpoints for Key Vault and storage, and VNet integration on the plan,
//    if the firm's policy requires it. It usually does; assume yes and budget for it.
// 2. An Elastic Premium plan rather than Consumption. The Graph backfill runs for
//    hours and Consumption's 10-minute ceiling will kill it. This is the sizing
//    decision most often got wrong first time.
// 3. Deployment slots and a staging Dataverse environment. A schema change tested
//    only in production is a schema change tested by the partners.
// 4. Alerts on the nightly orchestration: failure AND an unexpected row-count
//    delta. The worst failures here are silent, not loud.

@description('Short environment name: dev, test, prod')
param env string = 'dev'

@description('Azure region')
param location string = resourceGroup().location

@description('Dataverse environment URL, e.g. https://firm.crm11.dynamics.com')
param dataverseUrl string

var prefix = 'pursuit-${env}'

resource vault 'Microsoft.KeyVault/vaults@2023-07-01' = {
  name: '${prefix}-kv'
  location: location
  properties: {
    tenantId: subscription().tenantId
    sku: { family: 'A', name: 'standard' }
    // RBAC rather than access policies: auditable, and assignable to the managed
    // identity without a separate policy object to forget about.
    enableRbacAuthorization: true
    enableSoftDelete: true
    softDeleteRetentionInDays: 90
    enablePurgeProtection: true
  }
}

resource storage 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: replace('${prefix}st', '-', '')
  location: location
  kind: 'StorageV2'
  sku: { name: 'Standard_LRS' }
  properties: {
    minimumTlsVersion: 'TLS1_2'
    allowBlobPublicAccess: false
    supportsHttpsTrafficOnly: true
  }
}

resource insights 'Microsoft.Insights/components@2020-02-02' = {
  name: '${prefix}-ai'
  location: location
  kind: 'web'
  properties: { Application_Type: 'web' }
}

// Elastic Premium: the Graph backfill will not finish inside Consumption's
// 10-minute execution ceiling. See TODO 2.
resource plan 'Microsoft.Web/serverfarms@2023-12-01' = {
  name: '${prefix}-plan'
  location: location
  sku: { name: 'EP1', tier: 'ElasticPremium' }
  properties: { maximumElasticWorkerCount: 4 }
}

resource functions 'Microsoft.Web/sites@2023-12-01' = {
  name: '${prefix}-fn'
  location: location
  kind: 'functionapp'
  identity: { type: 'SystemAssigned' }
  properties: {
    serverFarmId: plan.id
    httpsOnly: true
    siteConfig: {
      netFrameworkVersion: 'v8.0'
      nodeVersion: '~20'
      ftpsState: 'Disabled'
      minTlsVersion: '1.2'
      appSettings: [
        { name: 'FUNCTIONS_EXTENSION_VERSION', value: '~4' }
        { name: 'FUNCTIONS_WORKER_RUNTIME', value: 'node' }
        { name: 'APPLICATIONINSIGHTS_CONNECTION_STRING', value: insights.properties.ConnectionString }
        { name: 'KEY_VAULT_NAME', value: vault.name }
        { name: 'DATAVERSE_URL', value: dataverseUrl }
        // NOTE: no secrets here, by design. Secret NAMES only; values are read
        // from Key Vault at call time using the managed identity below.
        { name: 'WORKDAY_SECRET_NAME', value: 'workday-isu' }
        { name: 'INTAPP_SECRET_NAME', value: 'intapp-client' }
        { name: 'HUBSPOT_SECRET_NAME', value: 'hubspot-private-app' }
      ]
    }
  }
}

// Key Vault Secrets User. Read-only: the Function reads secrets and never writes
// or lists them, so the narrower role is correct.
resource vaultRead 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  scope: vault
  name: guid(vault.id, functions.id, 'kv-secrets-user')
  properties: {
    roleDefinitionId: subscriptionResourceId(
      'Microsoft.Authorization/roleDefinitions',
      '4633458b-17de-408a-b874-0445c86b69e6'
    )
    principalId: functions.identity.principalId
    principalType: 'ServicePrincipal'
  }
}

output functionPrincipalId string = functions.identity.principalId
// MANUAL STEP, and it cannot be done in Bicep: register this principal as an
// application user in the Dataverse environment and assign it the Integration
// Service security role from dataverse/security-roles.json. Until that is done
// every sync returns 401 and the cause is not obvious from the logs.
output manualStep string = 'Register ${functions.identity.principalId} as a Dataverse application user on the Integration Service role'
