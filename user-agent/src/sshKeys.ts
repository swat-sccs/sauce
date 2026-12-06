import { Router } from 'express';
import * as jf from 'joiful';

import {
  catchErrors,
  getHomeOwner,
  LocalUser,
  logger,
  readFileAsUser,
  replaceFileAsUser,
  runAsUser,
} from './util';

const router = Router(); // eslint-disable-line new-cap

export const sshRouter = router;

sshRouter.get(
  '/:classYear/:username',
  catchErrors((req, res, next) => {
    const { error, value } = jf.validateAsClass(req.params, LocalUser);
    if (error) {
      logger.warn(`GET sshFile validation error: ${error.message}`);
      return res.status(400).send(error.message);
    }

    const homeDir = `/home/${value.classYear}/${value.username}`;
    const owner = getHomeOwner(homeDir);

    if (!owner) {
      return res.send('');
    }

    res.send(readFileAsUser(owner, `${homeDir}/.ssh/authorized_keys`));
  }),
);

sshRouter.post(
  '/:classYear/:username',
  catchErrors((req, res, next) => {
    const { error, value } = jf.validateAsClass(req.params, LocalUser);
    if (error) {
      logger.warn(`POST sshFile validation error: ${error.message}`);
      return res.status(400).send(error.message);
    }

    if (!req.is('text/plain')) {
      logger.warn(`getSSHFile body is not plaintext`);
      return res.status(400).send('Body must have type text/plain');
    }

    const homeDir = `/home/${value.classYear}/${value.username}`;
    const owner = getHomeOwner(homeDir);

    if (!owner) {
      logger.warn(`User ${value.username} (class: ${value.classYear}) does not exist`);
      return res
        .status(400)
        .send(`User ${value.username} (class: ${value.classYear}) does not exist`);
    }

    const sshDir = `${homeDir}/.ssh`;
    const file = `${sshDir}/authorized_keys`;

    // everything below runs as the user, so files are created with the right ownership and we
    // can't be tricked into following symlinks to files the user couldn't write themselves
    try {
      runAsUser(owner, '/bin/mkdir', ['-p', '-m', '700', '--', sshDir]);
      const existing = readFileAsUser(owner, file);
      const separator = existing === '' || existing.endsWith('\n') ? '' : '\n';

      logger.info(`Appending to authorized_keys file at ${file}`);
      replaceFileAsUser(owner, file, existing + separator + req.body.toString(), '077');
    } catch (e) {
      throw new Error(`Error updating ${file}: ${e.stderr?.toString()?.trimEnd()}`);
    }

    res.sendStatus(200);
  }),
);
