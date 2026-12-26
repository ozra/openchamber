// Run in a mobile chat with the timeline on. Test centered columns at their
// former clearance threshold without resizing the live transcript.
(() => {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;visibility:hidden;--mobile-timeline-width:36px;--padding-scale:1';
  host.innerHTML = '<div data-timeline-rail="mobile"><div class="chat-scroll"><div class="chat-message-column"><div></div></div></div></div>';
  document.body.append(host);
  try {
    for (const [mode, width] of [['normal', 52], ['wider', 68]]) {
      if (mode === 'wider') host.dataset.chatWidth = mode;
      host.style.width = `${width}rem`;
      const gap = host.getBoundingClientRect().right - host.querySelector('.chat-message-column > div').getBoundingClientRect().right;
      if (Math.abs(gap - 42) > 0.1) throw new Error(`${mode}: expected 42px, got ${gap}px`);
    }
  } finally {
    host.remove();
  }
})();
