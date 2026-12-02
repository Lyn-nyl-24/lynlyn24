export function mountComputeDrawer(root, getIndex) {
  const method = root.querySelector('[data-compute-method]');
  const status = root.querySelector('[data-compute-status]');
  let computations;
  function selectMode() {
    for (const panel of root.querySelectorAll('[data-compute-mode]')) {
      panel.hidden = panel.dataset.computeMode !== method.value;
    }
    if (root.open && method.value === 'massprog') computations?.then(tools => tools?.loadMassProg());
  }
  function openDrawer() {
    if (!root.open) return;
    if (!computations) {
      status.hidden = true;
      computations = import('./compute-tools.js').then(({mountComputations}) => {
        const tools = mountComputations(root, getIndex);
        for (const fieldset of root.querySelectorAll('fieldset')) fieldset.disabled = false;
        return tools;
      }).catch(error => {
        status.textContent = 'Could not load calculators · ' + error.message;
        status.hidden = false;
        computations = null;
      });
    }
    selectMode();
  }
  for (const fieldset of root.querySelectorAll('[data-compute-run]')) {
    fieldset.addEventListener('keydown', event => {
      if (event.key === 'Enter' && event.target.matches('input')) {
        event.preventDefault();
        fieldset.querySelector('#'+fieldset.dataset.computeRun).click();
      }
    });
  }
  method.addEventListener('change', selectMode);
  root.addEventListener('toggle', openDrawer);
  openDrawer();
}
