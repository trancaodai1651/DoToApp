const dns = require('node:dns');
const { isIPv4 } = require('node:net');

const host = process.env.DOTO_INTEGRATION_DB_HOST;
const address = process.env.DOTO_INTEGRATION_DB_IP;
if (!host || !isIPv4(address) || !address.startsWith('100.')) {
  throw new Error('Missing verified local PostgreSQL address');
}

// Keep the certificate hostname for TLS, but resolve it to the local tailnet
// address inside n8n. The system maps the machine's own hostname to loopback.
const originalLookup = dns.lookup;
dns.lookup = function lookup(name, ...args) {
  return originalLookup.call(this, name === host ? address : name, ...args);
};
