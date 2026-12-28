/**
 * Official-style Maritime Harbor Crest SVG Watermarks for all 15 WAVEGUARD Ports.
 * Embedded on the back side (fixed print watermark) of downloaded PDF/HTML reports
 * and previewed live in the Report Generator.
 * Note: These are custom vector harbor crests featuring each port's real UN/LOCODE,
 * name, geographic coordinates, and iconic maritime landmark — not external
 * trademarked bitmap files.
 */
import { MARITIME_PORTS, type MaritimePort } from '../components/portsCatalog';

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function centerEmblemSvg(code: string, stroke: string): string {
  switch (code) {
    case 'INMAA': // Chennai Port — Lighthouse + twin breakwaters + fouled anchor
      return `
        <path d="M126 178 L138 118 L162 118 L174 178 Z" fill="none" stroke="${stroke}" stroke-width="3.2"/>
        <rect x="134" y="102" width="32" height="16" rx="2" fill="none" stroke="${stroke}" stroke-width="3"/>
        <path d="M140 102 L150 86 L160 102" fill="${stroke}" opacity="0.55"/>
        <path d="M116 96 L92 84 M184 96 L208 84 M150 78 L150 62" stroke="${stroke}" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M74 188 Q106 168 134 184 Q150 192 166 184 Q194 168 226 188" fill="none" stroke="${stroke}" stroke-width="3.5" stroke-linecap="round"/>
        <path d="M78 202 Q114 190 150 202 Q186 190 222 202" fill="none" stroke="${stroke}" stroke-width="2.6" stroke-linecap="round"/>
        <line x1="150" y1="128" x2="150" y2="168" stroke="${stroke}" stroke-width="2.6"/>
        <path d="M138 158 Q150 176 162 158" fill="none" stroke="${stroke}" stroke-width="2.6"/>`;
    case 'INENR': // Kamarajar / Ennore — Twin jetties & energy flame beacon
      return `
        <path d="M84 184 L122 132 L178 132 L216 184" fill="none" stroke="${stroke}" stroke-width="3.2"/>
        <line x1="108" y1="156" x2="192" y2="156" stroke="${stroke}" stroke-width="2.4"/>
        <path d="M150 78 C166 96 166 116 150 124 C134 116 134 96 150 78 Z" fill="none" stroke="${stroke}" stroke-width="3.2"/>
        <path d="M150 94 C157 104 157 112 150 116 C143 112 143 104 150 94 Z" fill="${stroke}" opacity="0.45"/>
        <path d="M74 194 Q112 182 150 194 Q188 182 226 194" fill="none" stroke="${stroke}" stroke-width="3.2"/>`;
    case 'INKAT': // Kattupalli — Ship-to-shore container gantry cranes
    case 'INNSA': // JNPT Mumbai — Twin container cranes & gateway arch
      return `
        <path d="M98 180 L108 104 L124 104 L132 180" fill="none" stroke="${stroke}" stroke-width="3"/>
        <line x1="88" y1="114" x2="196" y2="114" stroke="${stroke}" stroke-width="3.2"/>
        <path d="M168 180 L176 104 L192 104 L200 180" fill="none" stroke="${stroke}" stroke-width="3"/>
        <rect x="134" y="138" width="22" height="18" fill="none" stroke="${stroke}" stroke-width="2.6"/>
        <rect x="134" y="158" width="22" height="18" fill="none" stroke="${stroke}" stroke-width="2.6"/>
        <line x1="145" y1="114" x2="145" y2="138" stroke="${stroke}" stroke-width="2" stroke-dasharray="3 3"/>
        <path d="M72 192 Q110 180 150 192 Q190 180 228 192" fill="none" stroke="${stroke}" stroke-width="3.4"/>`;
    case 'INCOK': // Kochi — Iconic Chinese fishing net arc & harbor beacon
      return `
        <path d="M92 178 Q128 84 198 124" fill="none" stroke="${stroke}" stroke-width="3.4"/>
        <path d="M198 124 L170 166 L218 166 Z" fill="none" stroke="${stroke}" stroke-width="2.8"/>
        <line x1="112" y1="178" x2="150" y2="108" stroke="${stroke}" stroke-width="2.4"/>
        <circle cx="116" cy="96" r="10" fill="none" stroke="${stroke}" stroke-width="2.8"/>
        <path d="M74 194 Q112 182 150 194 Q188 182 226 194" fill="none" stroke="${stroke}" stroke-width="3.2"/>
        <path d="M88 206 Q124 196 150 206 Q176 196 212 206" fill="none" stroke="${stroke}" stroke-width="2.4"/>`;
    case 'INVTZ': // Visakhapatnam — Dolphin's Nose headland & beacon
      return `
        <path d="M68 178 Q112 110 156 128 Q182 138 196 178" fill="none" stroke="${stroke}" stroke-width="3.5"/>
        <rect x="148" y="88" width="14" height="36" fill="none" stroke="${stroke}" stroke-width="2.8"/>
        <path d="M144 88 L155 74 L166 88" fill="${stroke}" opacity="0.5"/>
        <path d="M174 82 L202 72 M136 82 L108 72" stroke="${stroke}" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M70 192 Q110 178 150 192 Q190 178 230 192" fill="none" stroke="${stroke}" stroke-width="3.2"/>`;
    case 'LKCMB': // Colombo — Lotus compass & deepwater breakwater arc
      return `
        <path d="M150 78 C166 102 166 128 150 144 C134 128 134 102 150 78 Z" fill="none" stroke="${stroke}" stroke-width="2.8"/>
        <path d="M150 144 C122 134 106 112 110 92 C132 100 144 118 150 144 Z" fill="none" stroke="${stroke}" stroke-width="2.6"/>
        <path d="M150 144 C178 134 194 112 190 92 C168 100 156 118 150 144 Z" fill="none" stroke="${stroke}" stroke-width="2.6"/>
        <path d="M84 176 A68 40 0 0 0 216 176" fill="none" stroke="${stroke}" stroke-width="3.5"/>
        <path d="M74 196 Q112 184 150 196 Q188 184 226 196" fill="none" stroke="${stroke}" stroke-width="3"/>`;
    default: // Classic Maritime Anchor & 8-point Compass Rose Seal
      return `
        <circle cx="150" cy="144" r="46" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-dasharray="5 4"/>
        <polygon points="150,82 159,134 210,144 159,154 150,206 141,154 90,144 141,134" fill="none" stroke="${stroke}" stroke-width="2.4"/>
        <circle cx="150" cy="108" r="10" fill="none" stroke="${stroke}" stroke-width="3"/>
        <line x1="150" y1="118" x2="150" y2="178" stroke="${stroke}" stroke-width="3.6"/>
        <line x1="128" y1="130" x2="172" y2="130" stroke="${stroke}" stroke-width="3.2"/>
        <path d="M116 164 Q150 198 184 164" fill="none" stroke="${stroke}" stroke-width="3.6" stroke-linecap="round"/>`;
  }
}

export function buildPortSymbolSvg(port: MaritimePort, color = '#0369a1'): string {
  const shortName = port.name.replace(/\s*\(.*?\)\s*/g, '').toUpperCase().slice(0, 26);
  const coordLabel = `${port.lat.toFixed(3)}°N  •  ${port.lon.toFixed(3)}°E`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300" width="300" height="300" role="img" aria-label="${esc(port.name)} (${esc(port.code)}) emblem">
    <circle cx="150" cy="150" r="142" fill="none" stroke="${color}" stroke-width="4"/>
    <circle cx="150" cy="150" r="133" fill="none" stroke="${color}" stroke-width="1.6" stroke-dasharray="4 4"/>
    <circle cx="150" cy="150" r="108" fill="none" stroke="${color}" stroke-width="2.5"/>
    <path id="wg-top-arc" d="M 38,150 A 112,112 0 1,1 262,150" fill="none"/>
    <path id="wg-bot-arc" d="M 262,156 A 112,112 0 0,1 38,156" fill="none"/>
    <text font-family="Segoe UI, Arial, sans-serif" font-size="13.5" font-weight="800" fill="${color}" letter-spacing="2.2">
      <textPath href="#wg-top-arc" startOffset="50%" text-anchor="middle">${esc(shortName)}</textPath>
    </text>
    <text font-family="Consolas, monospace" font-size="11" font-weight="700" fill="${color}" letter-spacing="1.6">
      <textPath href="#wg-bot-arc" startOffset="50%" text-anchor="middle">${esc(port.basin.toUpperCase())} • ${esc(coordLabel)}</textPath>
    </text>
    ${centerEmblemSvg(port.code, color)}
    <rect x="108" y="218" width="84" height="22" rx="4" fill="none" stroke="${color}" stroke-width="2.4"/>
    <text x="150" y="233.5" text-anchor="middle" font-family="Consolas, monospace" font-size="13.5" font-weight="900" fill="${color}" letter-spacing="2">${esc(port.code)}</text>
    <text x="150" y="253" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="7.5" font-weight="700" fill="${color}" letter-spacing="1.8">PORT HARBOR SEAL</text>
  </svg>`;
}

export function getPortSymbolDataUri(portCode: string, color = '#0369a1'): string {
  const port = MARITIME_PORTS.find((p) => p.code === portCode) ?? MARITIME_PORTS[0];
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(buildPortSymbolSvg(port, color))}`;
}

export function getPortByCode(portCode: string): MaritimePort {
  return MARITIME_PORTS.find((p) => p.code === portCode) ?? MARITIME_PORTS[0];
}
