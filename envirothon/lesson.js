// No scores, notes, or personal data are sent or persisted.
const printButton = document.getElementById('print-notes');
printButton?.addEventListener('click', () => window.print());
// Expand filled text fields for printing, then restore their original height.
window.addEventListener('beforeprint', () => {
  document.querySelectorAll('.worksheet textarea').forEach(field => {
    field.dataset.originalHeight = field.style.height;
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight + 4}px`;
  });
});
window.addEventListener('afterprint', () => {
  document.querySelectorAll('.worksheet textarea').forEach(field => {
    field.style.height = field.dataset.originalHeight || '';
    delete field.dataset.originalHeight;
  });
});
