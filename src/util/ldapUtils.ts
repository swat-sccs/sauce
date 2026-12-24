import ldapEscape from 'ldap-escape';
import ldap, { Filter } from 'ldapjs';

import { logger } from './logging';

export const searchAsyncUid = (ldapClient: ldap.Client, uid: string) => {
  return searchAsync(ldapClient, ldapEscape.filter`(uid=${uid})`);
};

export const searchAsync = async (
  ldapClient: ldap.Client,
  filter: string,
  base: string = process.env.LDAP_SEARCH_BASE,
): Promise<any> => {
  return new Promise((resolve, reject) => {
    ldapClient.search(base, { filter: filter, scope: 'sub' }, (err, res) => {
      let found = false;
      if (err) {
        logger.error(`LDAP search error: ${err}`);
        return reject(err);
      }
      res.on('error', (err) => {
        logger.error(`LDAP search error: ${err}`);
        reject(err);
      });
      res.on('searchEntry', (entry) => {
        found = true;
        resolve(entry.object);
      });
      res.on('end', (result) => {
        if (!found) {
          if (result.status == 0) {
            resolve(null);
          } else {
            reject(result.errorMessage);
          }
        }
      });
    });
  });
};

export const searchAsyncMultiple = async (
  ldapClient: ldap.Client,
  filter: string | Filter,
  attributes: string | string[] = [],
  base: string = process.env.LDAP_SEARCH_BASE,
): Promise<any[]> => {
  return new Promise((resolve, reject) => {
    const results = [];
    ldapClient.search(
      base,
      { filter: filter, scope: 'sub', attributes: attributes },
      (err, res) => {
        if (err) {
          logger.error(`LDAP search error: ${err}`);
          return reject(err);
        }
        res.on('error', (err) => {
          logger.error(`LDAP search error: ${err}`);
          reject(err);
        });
        res.on('searchEntry', (entry) => {
          results.push(entry.object);
        });
        res.on('end', (result) => {
          if (result.status == 0) {
            resolve(results);
          } else {
            reject(result.errorMessage);
          }
        });
      },
    );
  });
};

// Write operations need the admin DN. They run on a short-lived connection of their own so that
// binding as admin never changes the identity of the shared search client (which would otherwise
// stay bound as admin and return attributes like userPassword to every later search).
const withAdminClient = async <T>(
  bindDn: string,
  bindSecret: string,
  action: (client: ldap.Client) => Promise<T>,
): Promise<T> => {
  // Tasks run one at a time (see modifyTask), so a server that accepts the connection and never
  // answers must not hold up every later one.
  const client = ldap.createClient({
    url: process.env.LDAP_URL,
    timeout: 10000,
    connectTimeout: 5000,
  });
  client.on('error', (err) => {
    logger.error(`LDAP admin client error: ${err}`);
  });

  try {
    await new Promise<void>((resolve, reject) => {
      client.bind(bindDn, bindSecret, (err) => {
        if (err) {
          logger.error(`LDAP bind error: ${err}`);
          reject(err);
        } else {
          resolve();
        }
      });
    });

    return await action(client);
  } finally {
    client.unbind(() => undefined);
  }
};

export const modifyLdap = async (
  _ldapClient: ldap.Client, // unused; kept so callers don't change
  name: string,
  change: ldap.Change,
  bindDn: string = process.env.LDAP_BIND_DN,
  bindSecret: string = process.env.LDAP_BIND_SECRET,
) => {
  return withAdminClient(
    bindDn,
    bindSecret,
    (client) =>
      new Promise<void>((resolve, reject) => {
        client.modify(name, change, (err) => {
          if (err) {
            logger.error(`LDAP modify error: ${err}`);
            reject(err);
          } else {
            resolve();
          }
        });
      }),
  );
};

export const addLdap = async (
  _ldapClient: ldap.Client, // unused; kept so callers don't change
  name: string,
  entry: object,
  bindDn: string = process.env.LDAP_BIND_DN,
  bindSecret: string = process.env.LDAP_BIND_SECRET,
) => {
  return withAdminClient(
    bindDn,
    bindSecret,
    (client) =>
      new Promise<void>((resolve, reject) => {
        client.add(name, entry, (err) => {
          if (err) {
            logger.error(`LDAP add error: ${err}`);
            reject(err);
          } else {
            resolve();
          }
        });
      }),
  );
};
