import { SCALE_FACTORS, type ArScalePreset } from '../data/seabasedS27Specifications';

/**
 * Controls physical AR/3D scale of the Seabased S2.7 assembly.
 * Default is 1:1 true real-world meters (buoy = 6.1 m wide, generator = 8.3 m tall).
 */
export class ModelScaleController {
  private preset: ArScalePreset = '1:1';
  private customScale = 1.0;

  public getPreset(): ArScalePreset {
    return this.preset;
  }

  public getScale(): number {
    return this.preset === 'free' ? this.customScale : SCALE_FACTORS[this.preset];
  }

  public setPreset(preset: ArScalePreset): number {
    this.preset = preset;
    if (preset !== 'free') {
      this.customScale = SCALE_FACTORS[preset];
    }
    return this.getScale();
  }

  public setFreeScale(scale: number): number {
    this.preset = 'free';
    this.customScale = Math.max(0.04, Math.min(1.5, Number.isFinite(scale) ? scale : 1.0));
    return this.customScale;
  }

  public getDisplayLabel(): string {
    if (this.preset === 'free') {
      const ratio = Math.round(1 / Math.max(0.01, this.customScale));
      return this.customScale >= 0.99 ? `${this.customScale.toFixed(2)}×` : `1:${ratio}`;
    }
    return this.preset === '1:1' ? '1:1 FULL SCALE' : `${this.preset} MODEL`;
  }
}
