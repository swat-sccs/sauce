import { zxcvbn, zxcvbnOptions } from '@zxcvbn-ts/core';
import zxcvbnCommonPackage from '@zxcvbn-ts/language-common';
import zxcvbnEnPackage from '@zxcvbn-ts/language-en';

// Keep these settings the same as in webStatic/src/js/resetPassword.js, so that the form and the
// server agree on what is too weak.
//
// Checking takes much longer the longer the password is and the more ways there are to undo letter
// swaps like "@" for "a". These limits keep it well under half a second. A password whose first 64
// characters are strong enough does not get weaker by being longer.
const CHECKED_LENGTH = 64;
const MAX_LETTER_SWAPS = 10;

zxcvbnOptions.setOptions({
  translations: zxcvbnEnPackage.translations,
  graphs: zxcvbnCommonPackage.adjacencyGraphs,
  dictionary: {
    ...zxcvbnCommonPackage.dictionary,
    ...zxcvbnEnPackage.dictionary,
    userInputs: ['sccs', 'swarthmore', 'correcthorsebatterystaple'],
  },
  l33tMaxSubstitutions: MAX_LETTER_SWAPS,
});

export const testPassword = async (password: string, username: string) =>
  zxcvbn(password.slice(0, CHECKED_LENGTH), [username]);
