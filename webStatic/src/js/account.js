/* eslint-disable require-jsdoc */

import * as bootstrap from 'bootstrap';

window.bootstrap = bootstrap;

const csrfToken = document.querySelector('meta[name="csrf-token"]').getAttribute('content');

document.getElementById('changePasswordButton').addEventListener('click', function () {
  const container = document.getElementById('alertContainer');
  const success = document.getElementById('passwordResetSuccess');
  const failure = document.getElementById('passwordResetFailure');
  const processing = document.getElementById('buttonProcessing');
  const btn = document.getElementById('changePasswordButton');
  const oldInner = btn.innerHTML;
  btn.innerHTML = processing.innerHTML;
  btn.disabled = true;
  fetch('/account/forgot', {
    method: 'post',
    headers: {
      'Content-Type': 'application/json',
      'CSRF-Token': csrfToken,
    },
    body: JSON.stringify({
      // constant set in the pug template
      // eslint-disable-next-line no-undef
      id: UID,
    }),
  })
    .then((res) => {
      if (res.status == 200) {
        container.innerHTML = success.innerHTML;
      } else {
        console.log(res.statusText);
        container.innerHTML = failure.innerHTML;
      }
      btn.innerHTML = oldInner;
      btn.disabled = false;
    })
    .catch((err) => {
      console.log(err);
      container.innerHTML = failure.innerHTML;
      btn.innerHTML = oldInner;
      btn.disabled = false;
    });
});

document
  .getElementById('forwardCustomCheck')
  .addEventListener('input', function updateCustomEmailField() {
    const customCheck = document.getElementById('forwardCustomCheck');
    const customEmail = document.getElementById('forwardCustomEmail');

    customEmail.disabled = !customCheck.checked;
    customEmail.required = customCheck.checked;
  });
