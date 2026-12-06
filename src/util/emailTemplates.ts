import fs from 'fs';

import { logger } from './logging';

const escapeHtml = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

// one-line template engine from https://stackoverflow.com/a/41077811
// values are HTML-escaped, since some (e.g. task data in admin notifications) are user-submitted
export const generateEmail = async (templateName: string, params: any): Promise<string> => {
  logger.debug(`Reading email template ${templateName}`);
  return new Promise((resolve, reject) => {
    fs.readFile(`emailTemplates/${templateName}`, {}, (err, data) => {
      if (err) {
        logger.error('Error reading email template', err);
        reject(err);
      } else {
        try {
          resolve(
            data.toString('utf8').replace(/\${([^}]*)}/g, (r, k) => {
              if (params[k] === undefined || params[k] === null || params[k] === '') {
                reject(new Error(`No value provided for ${k}`));
                return '';
              }
              return escapeHtml(String(params[k]));
            }),
          );
        } catch (err) {
          logger.error('Error parsing email template', err);
          reject(err);
        }
      }
    });
  });
};
