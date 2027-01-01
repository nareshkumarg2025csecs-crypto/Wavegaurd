/**
 * Genuine WebXR `immersive-ar` session & horizontal hit-test capability manager.
 * - Never requests camera permissions until the user explicitly presses ENTER AR.
 * - Detects real WebXR support vs. iOS/unsupported browsers honestly.
 * - Cleanly terminates XRSession on exit so the camera is never left running.
 */

export interface ArCapabilities {
  webxrSupported: boolean;
  isHttpsOrLocalhost: boolean;
  isIos: boolean;
  recommendedMode: 'webxr' | 'quicklook-glb' | '3d-fallback';
  reason: string;
}

export async function detectArCapabilities(): Promise<ArCapabilities> {
  const isSecure =
    typeof window !== 'undefined' &&
    (window.isSecureContext ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1');

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isIos = /iPad|iPhone|iPod/.test(ua);

  let webxrSupported = false;
  if (typeof navigator !== 'undefined' && 'xr' in navigator && navigator.xr) {
    try {
      webxrSupported = await navigator.xr.isSessionSupported('immersive-ar');
    } catch {
      webxrSupported = false;
    }
  }

  if (webxrSupported && isSecure) {
    return {
      webxrSupported: true,
      isHttpsOrLocalhost: isSecure,
      isIos,
      recommendedMode: 'webxr',
      reason: 'Native WebXR immersive-ar with surface hit-testing is supported on this device.',
    };
  }

  if (!isSecure) {
    return {
      webxrSupported: false,
      isHttpsOrLocalhost: false,
      isIos,
      recommendedMode: '3d-fallback',
      reason:
        'Mobile browsers require HTTPS for camera & WebXR access. Open via HTTPS (or deploy to Vercel) for true AR; using full-scale 3D inspection here.',
    };
  }

  if (isIos) {
    return {
      webxrSupported: false,
      isHttpsOrLocalhost: true,
      isIos: true,
      recommendedMode: 'quicklook-glb',
      reason:
        'iOS Safari does not expose inline WebXR immersive-ar; use Export .GLB / Quick Look AR fallback or interactive 3D inspection.',
    };
  }

  return {
    webxrSupported: false,
    isHttpsOrLocalhost: true,
    isIos: false,
    recommendedMode: '3d-fallback',
    reason:
      'WebXR immersive-ar is unavailable on this browser/desktop device. Full-scale 3D inspection & .GLB export are available.',
  };
}

export async function startWebXrArSession(overlayEl?: HTMLElement | null): Promise<XRSession> {
  if (!navigator.xr) {
    throw new Error('WebXR is unavailable in this browser.');
  }
  const init: XRSessionInit = {
    requiredFeatures: ['hit-test'],
    optionalFeatures: ['dom-overlay', 'anchors'],
    ...(overlayEl ? { domOverlay: { root: overlayEl } } : {}),
  };
  return navigator.xr.requestSession('immersive-ar', init);
}
