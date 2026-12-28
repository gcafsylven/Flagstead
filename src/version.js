// Single cache-bust token for fetched JSON manifests & dynamic image URLs.
// Do NOT append ?v= to ES module imports; server.js and build-dmg.sh serve with Cache-Control: no-store.
export const ASSET_VERSION = '59';
export const ASSET_QUERY = `v=${ASSET_VERSION}`;
