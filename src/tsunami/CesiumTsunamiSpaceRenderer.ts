/**
 * Non-destructive CesiumJS Space-to-Ocean Tsunami Renderer
 * Attaches cleanly to an EXISTING Cesium.Viewer instance (zero second viewer,
 * zero global camera override, complete cleanup on dispose).
 *
 * Renders:
 *  - Dynamic curved globe imagery layer driven by the live SWE `Float32Array` wave-height field
 *  - Sharp gradient wavefront crest highlight computed from |∇η| (never decorative circles!)
 *  - Earthquake fault-rupture plane (exact strike angle & length × width) + epicentre marker
 *  - Affected port ETA beacons with live arrival times & peak wave heights
 */

import type {
  DomainBounds,
  EarthquakeSourceParams,
  PortEtaEntry,
  TsunamiVizFlags,
} from './tsunamiModels';
import { formatSimDuration } from './tsunamiModels';

/* eslint-disable @typescript-eslint/no-explicit-any */
function sampleAmplitudeColor(
  etaM: number,
  gradMag: number,
  showAmplitude: boolean,
  showWavefront: boolean
): [number, number, number, number] {
  const absE = Math.abs(etaM);
  const crestBoost = showWavefront ? Math.min(1, gradMag * 2.2) : 0;

  if (absE < 0.025 && crestBoost < 0.14) return [0, 0, 0, 0];

  // Scientific multi-stop tsunami amplitude ramp (cm -> m):
  // Low (cyan) -> Moderate (teal/amber) -> High (orange) -> Extreme (crimson-white crest)
  let r = 0;
  let g = 229;
  let b = 255;
  let a = 0;

  if (showAmplitude) {
    if (absE < 0.35) {
      const t = absE / 0.35;
      r = 0 + t * 20;
      g = 175 + t * 55;
      b = 255;
      a = Math.round(t * 145);
    } else if (absE < 1.2) {
      const t = (absE - 0.35) / 0.85;
      r = 20 + t * 230;
      g = 230 - t * 35;
      b = 255 - t * 225;
      a = Math.round(145 + t * 65);
    } else if (absE < 3.0) {
      const t = (absE - 1.2) / 1.8;
      r = 250;
      g = 195 - t * 115;
      b = 30 + t * 25;
      a = Math.round(210 + t * 30);
    } else {
      const t = Math.min(1, (absE - 3.0) / 3.0);
      r = 255;
      g = 80 - t * 35 + t * 165;
      b = 55 + t * 175;
      a = 242;
    }
    // Slight cool trough contrast for negative drawdown so crest/trough dipole pops clearly
    if (etaM < -0.08) {
      r = Math.round(r * 0.35);
      g = Math.round(g * 0.65);
      b = Math.min(255, Math.round(b * 1.15 + 40));
      a = Math.round(a * 0.62);
    }
  }

  if (showWavefront && crestBoost > 0.16 && etaM > 0.015) {
    const w = Math.pow(crestBoost, 1.35);
    r = Math.round(r * (1 - w) + 235 * w);
    g = Math.round(g * (1 - w) + 252 * w);
    b = Math.round(b * (1 - w) + 255 * w);
    a = Math.max(a, Math.round(190 * w));
  }

  return [r, g, b, Math.min(245, a)];
}

export class CesiumTsunamiSpaceRenderer {
  private Cesium: any;
  private viewer: any;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private imgLayer: any = null;
  private overlayDs: any = null;
  private bounds: DomainBounds | null = null;
  private renderToken = 0;

  constructor(Cesium: any, viewer: any) {
    this.Cesium = Cesium;
    this.viewer = viewer;
    this.canvas = document.createElement('canvas');
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Could not initialize 2D canvas for tsunami renderer');
    this.ctx = ctx;
  }

  public updateWaveField(
    bounds: DomainBounds,
    nx: number,
    ny: number,
    eta: Float32Array,
    landMask: Uint8Array,
    flags: TsunamiVizFlags
  ): void {
    if (!this.viewer || this.viewer.isDestroyed()) return;
    this.bounds = bounds;

    if (!flags.amplitudeField && !flags.wavefront) {
      this.removeImagery();
      return;
    }

    if (this.canvas.width !== nx || this.canvas.height !== ny) {
      this.canvas.width = nx;
      this.canvas.height = ny;
    }

    const imgData = this.ctx.createImageData(nx, ny);
    const px = imgData.data;

    for (let iy = 0; iy < ny; iy++) {
      const row = iy * nx;
      for (let ix = 0; ix < nx; ix++) {
        const i = row + ix;
        const p4 = i * 4;
        if (landMask[i] === 0) {
          px[p4 + 3] = 0;
          continue;
        }
        const e = eta[i];
        const eR = ix < nx - 1 && landMask[i + 1] ? eta[i + 1] : e;
        const eL = ix > 0 && landMask[i - 1] ? eta[i - 1] : e;
        const eD = iy < ny - 1 && landMask[i + nx] ? eta[i + nx] : e;
        const eU = iy > 0 && landMask[i - nx] ? eta[i - nx] : e;
        const grad = Math.hypot((eR - eL) * 0.5, (eD - eU) * 0.5);

        const [r, g, b, a] = sampleAmplitudeColor(e, grad, flags.amplitudeField, flags.wavefront);
        px[p4] = r;
        px[p4 + 1] = g;
        px[p4 + 2] = b;
        px[p4 + 3] = a;
      }
    }

    this.ctx.putImageData(imgData, 0, 0);
    const dataUrl = this.canvas.toDataURL('image/png');
    const rect = this.Cesium.Rectangle.fromDegrees(
      bounds.lonMin,
      bounds.latMin,
      bounds.lonMax,
      bounds.latMax
    );

    const token = ++this.renderToken;
    this.Cesium.SingleTileImageryProvider.fromUrl(dataUrl, { rectangle: rect })
      .then((provider: any) => {
        if (token !== this.renderToken || !this.viewer || this.viewer.isDestroyed()) return;
        const prev = this.imgLayer;
        const added = this.viewer.imageryLayers.addImageryProvider(provider);
        added.alpha = 0.88;
        this.imgLayer = added;
        if (prev) this.viewer.imageryLayers.remove(prev, true);
      })
      .catch(() => {
        // Non-fatal frame drop
      });
  }

  public updateVectors(
    source: EarthquakeSourceParams,
    ports: PortEtaEntry[],
    flags: TsunamiVizFlags
  ): void {
    if (!this.viewer || this.viewer.isDestroyed()) return;
    const { Cesium } = this;

    if (!this.overlayDs) {
      this.overlayDs = new Cesium.CustomDataSource('waveguard-tsunami-space');
      this.viewer.dataSources.add(this.overlayDs);
    }
    this.overlayDs.entities.removeAll();

    // 1. Epicentre & Fault Rupture Rectangle (real strike, length, width!)
    if (flags.epicentreFault) {
      const strikeRad = Cesium.Math.toRadians(source.strikeDeg);
      const cosS = Math.cos(strikeRad);
      const sinS = Math.sin(strikeRad);
      const halfL = source.faultLengthKm * 500;
      const halfW = source.faultWidthKm * 500;
      const mPerDegLat = 111320;
      const mPerDegLon = Math.max(10000, 111320 * Math.cos(Cesium.Math.toRadians(source.lat)));

      const corners: Array<[number, number]> = [
        [-halfL, -halfW],
        [halfL, -halfW],
        [halfL, halfW],
        [-halfL, halfW],
      ];
      const degArr: number[] = [];
      for (const [xl, yl] of corners) {
        const eastM = xl * sinS - yl * cosS;
        const northM = xl * cosS + yl * sinS;
        degArr.push(source.lon + eastM / mPerDegLon, source.lat + northM / mPerDegLat);
      }

      this.overlayDs.entities.add({
        polygon: {
          hierarchy: Cesium.Cartesian3.fromDegreesArray(degArr),
          material: Cesium.Color.fromCssColorString('#F43F5E').withAlpha(0.28),
          outline: true,
          outlineColor: Cesium.Color.fromCssColorString('#FFE4E6'),
          outlineWidth: 2,
          height: 550,
        },
      });

      this.overlayDs.entities.add({
        position: Cesium.Cartesian3.fromDegrees(source.lon, source.lat, 800),
        point: {
          pixelSize: 13,
          color: Cesium.Color.fromCssColorString('#F43F5E'),
          outlineColor: Cesium.Color.WHITE,
          outlineWidth: 2.5,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        label: {
          text: `EPICENTRE • Mw ${source.magnitudeMw.toFixed(1)}\n${source.lat.toFixed(2)}°, ${source.lon.toFixed(2)}° • ${source.depthKm} km`,
          font: '700 10.5px Inter, sans-serif',
          fillColor: Cesium.Color.WHITE,
          showBackground: true,
          backgroundColor: Cesium.Color.fromCssColorString('#2A050D').withAlpha(0.92),
          backgroundPadding: new Cesium.Cartesian2(7, 4),
          pixelOffset: new Cesium.Cartesian2(0, -18),
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
      });
    }

    // 2. Affected Ports & Live ETA Beacons
    if (flags.affectedPorts) {
      for (const p of ports) {
        const hit = p.arrivalTimeS !== null;
        const col = hit ? '#F59E0B' : '#00E5FF';
        const etaStr = hit ? `ETA ${formatSimDuration(p.arrivalTimeS!)} • ${p.peakAmpM.toFixed(2)}m` : `${Math.round(p.distanceKm)} km • Pending`;
        this.overlayDs.entities.add({
          position: Cesium.Cartesian3.fromDegrees(p.lon, p.lat, 240),
          point: {
            pixelSize: hit ? 11 : 7,
            color: Cesium.Color.fromCssColorString(col),
            outlineColor: Cesium.Color.WHITE,
            outlineWidth: hit ? 2 : 1,
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
          },
          label: {
            text: `${p.code} • ${etaStr}`,
            font: hit ? '700 9.5px Inter, sans-serif' : '600 9px Inter, sans-serif',
            fillColor: hit ? Cesium.Color.fromCssColorString('#FEF3C7') : Cesium.Color.fromCssColorString('#E0F2FE'),
            showBackground: true,
            backgroundColor: Cesium.Color.fromCssColorString('#040B18').withAlpha(0.88),
            backgroundPadding: new Cesium.Cartesian2(5, 3),
            pixelOffset: new Cesium.Cartesian2(0, -14),
            verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
            distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 9500000),
          },
        });
      }
    }
  }

  public flyToView(
    mode: 'space' | 'regional' | 'ocean' | 'source' | 'follow',
    source: EarthquakeSourceParams,
    followPos?: { lat: number; lon: number },
    bounds?: DomainBounds
  ): void {
    if (!this.viewer || this.viewer.isDestroyed()) return;
    const { Cesium } = this;
    const b = bounds ?? this.bounds;
    const midLat = b ? (b.latMin + b.latMax) * 0.5 : source.lat;
    const midLon = b ? (b.lonMin + b.lonMax) * 0.5 : source.lon;

    let lat = source.lat;
    let lon = source.lon;
    let alt = 4500000;
    let pitchDeg = -90;

    if (mode === 'space') {
      lat = midLat;
      lon = midLon;
      alt = 12000000;
    } else if (mode === 'regional') {
      lat = midLat;
      lon = midLon;
      alt = 4400000;
    } else if (mode === 'source') {
      lat = source.lat;
      lon = source.lon;
      alt = 1900000;
    } else if (mode === 'follow' && followPos) {
      lat = followPos.lat;
      lon = followPos.lon;
      alt = 2400000;
    } else if (mode === 'ocean') {
      lat = followPos?.lat ?? source.lat;
      lon = followPos?.lon ?? source.lon;
      alt = 650000;
      pitchDeg = -72;
    }

    this.viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(lon, lat, alt),
      orientation: { heading: 0, pitch: Cesium.Math.toRadians(pitchDeg), roll: 0 },
      duration: 1.8,
      easingFunction: Cesium.EasingFunction.CUBIC_IN_OUT,
    });
  }

  private removeImagery(): void {
    this.renderToken++;
    if (this.imgLayer && this.viewer && !this.viewer.isDestroyed()) {
      this.viewer.imageryLayers.remove(this.imgLayer, true);
    }
    this.imgLayer = null;
  }

  public dispose(): void {
    this.removeImagery();
    if (this.overlayDs && this.viewer && !this.viewer.isDestroyed()) {
      this.viewer.dataSources.remove(this.overlayDs, true);
    }
    this.overlayDs = null;
  }
}
