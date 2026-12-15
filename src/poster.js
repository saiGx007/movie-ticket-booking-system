// Keep unavailable artwork distinct from the Avengers poster.
export function fallbackPoster(title) {
  const label = document.createElement('span');
  label.textContent = title || 'SpotLight';
  const size = Math.min(56, Math.floor(830 / label.textContent.length));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900" viewBox="0 0 600 900">
    <rect width="600" height="900" fill="#102822"/>
    <circle cx="300" cy="300" r="180" fill="#20654e"/>
    <path d="M258 225L378 300L258 375Z" fill="#e4f6cf"/>
    <g font-family="sans-serif" text-anchor="middle" fill="white">
      <text x="300" y="630" font-size="${size}" font-weight="bold">${label.innerHTML}</text>
      <text x="300" y="810" font-size="20" letter-spacing="6">SPOTLIGHT</text>
    </g>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
