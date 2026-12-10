const fill = (body, cls = 'h-5 w-5') => `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true" fill="currentColor">${body}</svg>`;
const line = (body, cls = 'h-5 w-5') => `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const icons = {
  play: fill('<path d="M8 5v14l11-7z"/>'),
  pause: fill('<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>'),
  prev: fill('<path d="M6 6h2v12H6zM20 6v12L9.5 12z"/>'),
  next: fill('<path d="M16 6h2v12h-2zM4 6l10.5 6L4 18z"/>'),
  up: line('<path d="m6 15 6-6 6 6"/>'),
  down: line('<path d="m6 9 6 6 6-6"/>'),
  close: line('<path d="M6 6l12 12M18 6 6 18"/>'),
  left: line('<path d="m15 6-6 6 6 6"/>', 'h-8 w-8'),
  right: line('<path d="m9 6 6 6-6 6"/>', 'h-8 w-8'),
  volOn: line('<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>'),
  volOff: line('<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="m22 9-6 6m0-6 6 6"/>'),
};
