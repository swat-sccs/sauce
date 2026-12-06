import { Router } from 'express';
import * as jf from 'joiful';

import {
  catchErrors,
  getHomeOwner,
  LocalUser,
  logger,
  readFileAsUser,
  replaceFileAsUser,
} from './util';

const router = Router(); // eslint-disable-line new-cap

export const forwardingRouter = router;

forwardingRouter.get(
  '/:classYear/:username',
  catchErrors((req, res, next) => {
    const { error, value } = jf.validateAsClass(req.params, LocalUser);
    if (error) {
      logger.warn(`GET forwardFile validation error: ${error.message}`);
      return res.status(400).send(error.message);
    }

    const homeDir = `/home/${value.classYear}/${value.username}`;
    const owner = getHomeOwner(homeDir);

    if (!owner) {
      return res.send('');
    }

    res.send(readFileAsUser(owner, `${homeDir}/.forward`));
  }),
);

forwardingRouter.post(
  '/:classYear/:username',
  catchErrors((req, res, next) => {
    const { error, value } = jf.validateAsClass(req.params, LocalUser);
    if (error) {
      logger.warn(`POST forwardFile validation error: ${error.message}`);
      return res.status(400).send(error.message);
    }

    if (!req.is('text/plain')) {
      logger.warn(`getForwardFile body is not plaintext`);
      return res.status(400).send('Body must have type text/plain');
    }

    const homeDir = `/home/${value.classYear}/${value.username}`;
    const owner = getHomeOwner(homeDir);

    if (owner) {
      const file = `${homeDir}/.forward`;
      logger.info(`Replacing contents of forward file at ${file}`);
      try {
        replaceFileAsUser(owner, file, req.body.toString());
      } catch (e) {
        throw new Error(`Error writing ${file}: ${e.stderr?.toString()?.trimEnd()}`);
      }
      res.sendStatus(200);
    } else {
      logger.warn(`User ${value.username} (class: ${value.classYear}) does not exist`);
      return res
        .status(400)
        .send(`User ${value.username} (class: ${value.classYear}) does not exist`);
    }
  }),
);
