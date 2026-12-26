// Run in a phone browser on Settings > Appearance at 43% spacing and 75%
// relative line density. Repeat at 25%, 100% and 200% spacing.
(() => {
  const rows = document.querySelectorAll('[data-settings-item^="appearance."]');
  const results = [];
  for (const row of rows) {
    const box = row.querySelector('button use[href="#oc-subtract"]')?.closest('button')?.parentElement;
    if (!box) continue;
    const { top, bottom } = box.getBoundingClientRect();
    for (const child of box.children) {
      const rect = child.getBoundingClientRect();
      if (rect.top < top || rect.bottom > bottom) {
        throw new Error(`${row.dataset.settingsItem}: ${child.tagName} clipped at ${rect.height}px`);
      }
    }
    results.push(row.dataset.settingsItem);
  }
  if (!results.includes('appearance.spacing-density') || !results.includes('appearance.editor-font-size')) {
    throw new Error('Open Appearance with both editable and button-only steppers visible');
  }
  return results;
})();
