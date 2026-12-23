export function focusedTitleField(): HTMLElement | null {
  const element = document.activeElement;
  return element instanceof HTMLElement && element.matches("[data-title-field]") ? element : null;
}
