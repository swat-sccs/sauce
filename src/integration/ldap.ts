import LdapAuth from 'ldapauth-fork';
import ldap from 'ldapjs';

import { logger } from '../util/logging';

export const LDAP_CONFIG: LdapAuth.Options = {
  url: process.env.LDAP_URL,
  searchBase: process.env.LDAP_SEARCH_BASE,
  searchFilter: '(uid={{username}})',
};

// Shared client for searches. Without `reconnect`, one dropped connection leaves every later search
// waiting forever. With the queue disabled, searches fail right away while LDAP is unreachable.
export const ldapClient = ldap.createClient({
  url: process.env.LDAP_URL,
  reconnect: true,
  queueDisable: true,
  timeout: 10000,
  connectTimeout: 5000,
});

ldapClient.on('error', (err) => {
  logger.error(`LdapClient error: ${err}`);
});
ldapClient.on('connectError', (err) => {
  logger.error(`LdapClient could not connect: ${err}`);
});
ldapClient.on('connect', () => {
  logger.info('LdapClient connected');
});
