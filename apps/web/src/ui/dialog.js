// Confirmation dialog built on <dialog>: focus trap, Esc to dismiss and the
// backdrop come from the browser. ask() resolves true only when the person
// picks the confirming action.

let dialog = null;

function build() {
  dialog = document.createElement('dialog');
  dialog.className = 'modal';
  dialog.innerHTML = `<form method="dialog">
  <h2 class="modal-title"></h2>
  <p class="modal-body"></p>
  <div class="modal-actions">
    <button value="cancel" class="secondary modal-cancel"></button>
    <button value="ok" class="modal-ok"></button>
  </div>
</form>`;
  // A click on the backdrop (outside the panel) dismisses.
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close('cancel');
  });
  document.body.appendChild(dialog);
}

/**
 * @param {{ title: string, body?: string, confirm: string, cancel?: string, danger?: boolean }} o
 * @returns {Promise<boolean>}
 */
export function ask({ title, body = '', confirm, cancel = 'Cancel', danger = false }) {
  if (!dialog) build();
  if (dialog.open) dialog.close('cancel');
  dialog.querySelector('.modal-title').textContent = title;
  const p = dialog.querySelector('.modal-body');
  p.textContent = body;
  p.hidden = !body;
  const ok = dialog.querySelector('.modal-ok');
  const no = dialog.querySelector('.modal-cancel');
  ok.textContent = confirm;
  no.textContent = cancel;
  ok.className = 'modal-ok' + (danger ? ' danger' : '');
  dialog.classList.toggle('is-danger', danger);
  dialog.returnValue = '';
  dialog.showModal();
  // Destructive actions start on the safe button; others on the action.
  (danger ? no : ok).focus();
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok'), { once: true });
  });
}
