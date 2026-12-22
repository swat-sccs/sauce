/**
 * Names nobody can register. A username becomes a login on every SCCS machine and
 * an @sccs.swarthmore.edu address, so these would clash with a system account or
 * receive mail meant for whoever runs the service.
 */
const RESERVED_USERNAMES = new Set([
  // system and service accounts
  ...['root', 'daemon', 'bin', 'sys', 'sync', 'adm', 'games', 'man', 'lp', 'mail', 'news'],
  ...['uucp', 'proxy', 'www-data', 'backup', 'list', 'irc', 'ftp', 'nobody', 'halt', 'shutdown'],
  ...['operator', 'sshd', 'messagebus', 'dbus', 'polkitd', 'tss', 'chrony', 'ntp', 'rpc', 'rpcuser'],
  ...['nfsnobody', 'sssd', 'nslcd', 'ldap', 'openldap', 'postfix', 'dovecot', 'mailman', 'apache'],
  ...['nginx', 'mysql', 'postgres', 'mongodb', 'redis', 'rabbitmq', 'docker', 'git', 'sudo', 'wheel'],
  // addresses people write to when something is wrong (RFC 2142), or expect to be official
  ...['abuse', 'hostmaster', 'mailer-daemon', 'noc', 'postmaster', 'security', 'webmaster'],
  ...['admin', 'administrator', 'help', 'info', 'no-reply', 'noreply', 'sccs', 'staff', 'support'],
  ...['sysadmin'],
]);

export const isReservedUsername = (username: string): boolean =>
  RESERVED_USERNAMES.has(username.toLowerCase());
