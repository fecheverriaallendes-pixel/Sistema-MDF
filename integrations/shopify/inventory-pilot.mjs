import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const API_VERSION = '2026-10';
const BODEGA_27 = 'gid://shopify/Location/91655930010';

async function request(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`Request failed with HTTP ${response.status} at ${new URL(url).hostname}`);
  const data = await response.json();
  if (data.errors?.length) throw new Error(data.errors.map(error => error.message).join('\n'));
  return data;
}

function requireEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
}

async function getShopifyClient() {
  const store = 'gm4n2r-da.myshopify.com';
  const credentials = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: requireEnv('MDF_SHOPIFY_CLIENT_ID'),
    client_secret: requireEnv('MDF_SHOPIFY_CLIENT_SECRET'),
  });
  const { access_token: token } = await request(`https://${store}/admin/oauth/access_token`, {
    method: 'POST',
    body: credentials,
  });
  if (typeof token !== 'string' || !token) throw new Error('Shopify did not issue an access token');
  return async (query, variables) => {
    const result = await request(`https://${store}/admin/api/${API_VERSION}/graphql.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': token },
      body: JSON.stringify({ query, variables }),
    });
    return result.data;
  };
}

async function getMdfStock(sku) {
  const project = requireEnv('MDF_FIREBASE_PROJECT_ID');
  const token = requireEnv('MDF_FIREBASE_ACCESS_TOKEN');
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(project)}/databases/(default)/documents:runQuery`;
  const data = await request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ structuredQuery: {
      from: [{ collectionId: 'stock' }],
      select: { fields: [{ fieldPath: 'codigo' }, { fieldPath: 'stockActual' }] },
      where: { fieldFilter: { field: { fieldPath: 'codigo' }, op: 'EQUAL', value: { stringValue: sku } } },
      limit: 2,
    } }),
  });
  const matches = data.flatMap(row => row.document ? [row.document.fields] : []);
  if (matches.length !== 1) throw new Error(`Expected exactly one MDF stock record for ${sku}, got ${matches.length}`);
  const fields = matches[0];
  const quantity = fields.stockActual?.integerValue ?? fields.stockActual?.doubleValue;
  if (quantity == null) throw new Error(`Missing stockActual for ${sku}`);
  return Number(quantity);
}

export function planInventoryUpdate(sku, mdfQuantity, variants, location = BODEGA_27) {
  if (!Number.isSafeInteger(mdfQuantity) || mdfQuantity < 0) {
    throw new Error(`Invalid MDF quantity for ${sku}: ${mdfQuantity}`);
  }
  const matches = variants.filter(variant => variant.sku === sku);
  if (matches.length !== 1) throw new Error(`Expected exactly one Shopify variant for ${sku}, got ${matches.length}`);
  const item = matches[0].inventoryItem;
  const available = item.inventoryLevel?.quantities.find(quantity => quantity.name === 'available')?.quantity;
  if (!item.tracked || !Number.isSafeInteger(available)) {
    throw new Error(`Tracking or inventory level missing for ${sku} at Bodega 27`);
  }
  return { inventoryItemId: item.id, locationId: location, quantity: mdfQuantity, changeFromQuantity: available };
}

async function main() {
  const args = process.argv.slice(2);
  const sku = args[0];
  if (!/^MDF-[A-Z0-9-]+$/.test(sku ?? '') || args.length > 2 || (args[1] && args[1] !== '--apply')) {
    throw new Error('Usage: node integrations/shopify/inventory-pilot.mjs MDF-123 [--apply]');
  }
  const apply = args[1] === '--apply';
  const shopify = await getShopifyClient();
  const [stock, data] = await Promise.all([
    getMdfStock(sku),
    shopify(`query($search:String!,$location:ID!) {
      location(id:$location) { id fulfillsOnlineOrders }
      productVariants(first:10,query:$search) {
        pageInfo { hasNextPage }
        nodes { sku inventoryItem { id tracked inventoryLevel(locationId:$location) { quantities(names:["available"]) { name quantity } } } }
      }
    }`, { search: `sku:"${sku}"`, location: BODEGA_27 }),
  ]);
  if (!data.location || data.productVariants.pageInfo.hasNextPage) throw new Error('Could not verify the Shopify location or unique SKU');
  const plan = planInventoryUpdate(sku, stock, data.productVariants.nodes);
  const changed = plan.quantity !== plan.changeFromQuantity;
  if (!apply || !changed) {
    console.log(JSON.stringify({ sku, mode: 'read-only', mdf: stock, shopify: plan.changeFromQuantity, changed }));
    return;
  }
  if (data.location.fulfillsOnlineOrders) throw new Error('Pilot writes require Bodega 27 to be disabled for online fulfillment');
  const result = await shopify(`mutation($input:InventorySetQuantitiesInput!) {
    inventorySetQuantities(input:$input) @idempotent(key:"${randomUUID()}") {
      inventoryAdjustmentGroup { id } userErrors { code message }
    }
  }`, { input: { name: 'available', reason: 'correction', quantities: [plan] } });
  const operation = result.inventorySetQuantities;
  if (operation.userErrors.length) throw new Error(operation.userErrors.map(error => `${error.code}: ${error.message}`).join('\n'));
  if (!operation.inventoryAdjustmentGroup) throw new Error('Shopify did not confirm the inventory adjustment');
  console.log(JSON.stringify({ sku, mode: 'applied', previous: plan.changeFromQuantity, available: stock }));
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
