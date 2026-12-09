import { layoutRoof, type RoofLayout } from './geometry.js';
import { priceEstimate, type EstimateInput, type EstimateResult } from './pricing.js';
import type { CalculatorSettings } from './settings.js';

export { estimateInputSchema, type EstimateInput, type EstimateResult, type EstimateYear } from './pricing.js';

export function calculate(input: EstimateInput, settings: CalculatorSettings, optionalLayout?: RoofLayout): EstimateResult {
  const layout = input.roof ? optionalLayout ?? layoutRoof(input.roof, settings) : null;
  return priceEstimate(input, settings, layout);
}
