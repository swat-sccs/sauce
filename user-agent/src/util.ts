import { execFileSync } from 'child_process';
import { RequestHandler, Response } from 'express';
import { lstatSync } from 'fs';
import * as jf from 'joiful';
import { RateLimiterMemory, RateLimiterRes } from 'rate-limiter-flexible';
import { Logger } from 'tslog';

export const catchErrors = (action: RequestHandler): RequestHandler => {
  return async (req, res, next): Promise<any> => {
    try {
      return await action(req, res, next);
    } catch (err) {
      next(err);
    }
  };
};

const USERNAME_REGEX = /^[a-z][-a-z0-9]*$/;
const CLASSYEAR_REGEX = /^(\d\d|faculty|staff)$/;

/**
 */
export class LocalUser {
  @(jf.string().regex(USERNAME_REGEX, 'POSIX username').required())
  username: string;

  @(jf.string().regex(CLASSYEAR_REGEX, 'classYear').required())
  classYear: string;
}

export const logger = new Logger();

export interface HomeOwner {
  uid: number;
  gid: number;
}

/**
 * Returns the owner of a user's home directory, or null if it doesn't exist, isn't a real
 * directory (e.g. is a symlink), or is owned by root.
 */
export const getHomeOwner = (homeDir: string): HomeOwner | null => {
  try {
    const stat = lstatSync(homeDir);
    if (!stat.isDirectory() || stat.uid === 0) {
      return null;
    }
    return { uid: stat.uid, gid: stat.gid };
  } catch (e) {
    if (e.code === 'ENOENT') {
      return null;
    }
    throw e;
  }
};

/**
 * Runs a program as the owner of a home directory rather than as root.
 *
 * This agent runs as root, but everything inside a user's home directory is controlled by that
 * user. Touching files there as root lets a user point e.g. ~/.forward or ~/.ssh at /etc/shadow or
 * /root/.ssh/authorized_keys and have us read or write it for them. Doing the file operations with
 * the user's own uid/gid (and no supplementary groups) means the kernel enforces their permissions.
 */
export const runAsUser = (owner: HomeOwner, file: string, args: string[], input?: string): Buffer =>
  execFileSync(file, args, {
    uid: owner.uid,
    gid: owner.gid,
    cwd: '/',
    env: { PATH: '/usr/bin:/bin' },
    input: input,
    stdio: ['pipe', 'pipe', 'pipe'],
  });

/**
 * Reads a file as the given user. Returns the empty string if it doesn't exist or isn't readable.
 */
export const readFileAsUser = (owner: HomeOwner, file: string): string => {
  try {
    return runAsUser(owner, '/bin/cat', ['--', file]).toString();
  } catch (e) {
    logger.debug(`Could not read ${file}: ${e.stderr?.toString()?.trimEnd()}`);
    return '';
  }
};

/**
 * Atomically replaces a file as the given user by writing a temporary file next to it and renaming
 * it into place. Renaming (rather than writing in place) also works when the existing file is owned
 * by root, e.g. one written by older versions of this agent.
 */
export const replaceFileAsUser = (
  owner: HomeOwner,
  file: string,
  contents: string,
  umask = '022',
): void => {
  runAsUser(
    owner,
    '/bin/sh',
    ['-c', 'umask "$2" && cat > "$1.sauce-tmp" && mv -f "$1.sauce-tmp" "$1"', 'sh', file, umask],
    contents,
  );
};

const setRateLimitHeaders = (limiterRes: RateLimiterRes | null, res: Response) => {
  if (limiterRes) {
    res.setHeader(
      'X-RateLimit-Limit',
      (limiterRes.remainingPoints || 0) + (limiterRes.consumedPoints || 0),
    );
    res.setHeader('X-RateLimit-Remaining', limiterRes.remainingPoints || 0);
    res.setHeader(
      'X-RateLimit-Reset',
      Math.ceil(new Date(Date.now() + limiterRes.msBeforeNext).getTime() / 1000),
    );
  }
};

// paranoid, only allows one failed key per IP every five seconds
// this thing should only be getting requests from the SAUCE frontend server, which should have the
// key configured statically - we aren't locking out people for typos
const requestRateLimiter = new RateLimiterMemory({
  keyPrefix: 'ratelimit_auth_failures',
  points: 1, // 1 requests
  duration: 5, // per 5 seconds
});

export const denyRateLimited: RequestHandler = catchErrors(async (req, res, next) => {
  try {
    const limiterRes = await requestRateLimiter.get(req.ip);
    setRateLimitHeaders(limiterRes, res);

    if (limiterRes && (limiterRes.remainingPoints || 0) <= 0) {
      res.setHeader('Retry-After', Math.ceil(limiterRes.msBeforeNext / 1000));
      res.sendStatus(429);
    } else {
      next();
    }
  } catch (e) {
    if (e instanceof Error) {
      throw e;
    } else {
      setRateLimitHeaders(e, res);
      res.setHeader('Retry-After', Math.ceil(e.msBeforeNext / 1000));
      res.sendStatus(429);
    }
  }
});

// penalize for incorrect attempts
export const penalizeLimiter: RequestHandler = catchErrors(async (req, res, next) => {
  await requestRateLimiter.penalty(req.ip);
});
