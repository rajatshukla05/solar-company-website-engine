import { z } from 'zod';
import type { RoofLayout } from './geometry.js';
import { roofDesignSchema } from './roof-schema.js';
import { cityKey, type CalculatorSettings } from './settings.js';

export const estimateInputSchema = z.object({
  city: z.string().trim().min(1).max(72),
  monthlyBillPaise: z.number().int().positive().max(100_000_000).optional(),
  monthlyUnits: z.number().finite().positive().max(1_000_000).optional(),
  propertyType: z.enum(['RESIDENTIAL', 'COMMERCIAL', 'INDUSTRIAL']),
  roofType: z.enum(['FLAT', 'SLOPED', 'OTHER']),
  roof: roofDesignSchema.optional(),
  roofAreaM2: z.number().finite().positive().max(1_000_000).optional(),
  configuration: z.enum(['BUDGET', 'RECOMMENDED', 'MAX']).optional(),
}).strict().superRefine((input, context) => {
  if (input.monthlyUnits === undefined && input.monthlyBillPaise === undefined) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['monthlyUnits'],
      message: 'Enter your monthly electricity consumption or bill amount.',
    });
  }
});

export type EstimateInput = z.infer<typeof estimateInputSchema>;

export type EstimateYear = {
  year: number;
  generationUnits: number;
  selfConsumedUnits: number;
  exportedUnits: number;
  savingsPaise: number;
  cumulativeSavingsPaise: number;
};

export type EstimateResult = {
  settingsVersion: number;
  verificationStatus: 'UNVERIFIED';
  requestedCity: string;
  city: string;
  tariffPaise: number;
  generationPerKwPerDay: number;
  exportRatePaise: number;
  degradation: number;
  escalation: number;
  monthlyUnits: number;
  requiredKw: number;
  recommendedPanels: number;
  chosenPanels: number;
  configuration: 'BUDGET' | 'RECOMMENDED' | 'MAX';
  configurationPanels: { budget: number; recommended: number; max: number | null };
  theoreticalMaxPanels: number | null;
  feasiblePanels: number | null;
  roofAreaM2: number | null;
  usableAreaM2: number | null;
  systemKw: number;
  grossCostPaise: number;
  subsidyPaise: number;
  netCostPaise: number;
  annualGenerationUnits: number;
  annualSavingsPaise: number;
  cumulativeSavingsPaise: number;
  simplePaybackYears: number | null;
  cumulativeBreakEvenYear: number | null;
  annualCo2Kg: number;
  billCoverage: number;
  yearly: EstimateYear[];
  layout: RoofLayout | null;
  warnings: string[];
};

function selectSlab<T extends { upToKw: number | null }>(slabs: T[], systemKw: number): T | undefined {
  return slabs.find(({ upToKw }) => upToKw === null || systemKw <= upToKw);
}

export function priceEstimate(input: EstimateInput, settings: CalculatorSettings, fullLayout: RoofLayout | null = null): EstimateResult {
  const data = estimateInputSchema.parse(input);
  const warnings: string[] = [];
  const city = settings.cities.find(({ name, active }) => active && cityKey(name) === cityKey(data.city));
  const defaultCity = settings.cities.find(({ name, active }) => active && cityKey(name) === cityKey(settings.defaultCity));
  const rate = city ?? defaultCity;
  if (!rate) throw new Error('The settings have no active default city.');
  if (!city) warnings.push(`Rates for ${data.city} are unavailable. The estimate uses ${rate.name} rates.`);

  const monthlyUnits = data.monthlyUnits ?? data.monthlyBillPaise! / rate.tariffPaise;
  if (data.monthlyUnits === undefined) {
    warnings.push('Bill-based consumption is approximate because fixed charges and tariff slabs vary.');
  }
  if (data.propertyType === 'RESIDENTIAL'
    && (data.monthlyBillPaise ?? monthlyUnits * rate.tariffPaise) >= settings.highBillThresholdPaise) {
    warnings.push('This usage is high for a residential estimate. Check your bill category or request a tailored quote.');
  }

  const requiredKw = Math.ceil(2 * monthlyUnits / (30 * rate.genPerKwPerDay)) / 2;
  const requiredPanels = Math.ceil(requiredKw * 1000 / settings.panelWatt);
  if (Boolean(data.roof) !== Boolean(fullLayout)) throw new Error('Drawn roofs require their computed layout.');
  const roofAreaM2 = fullLayout?.grossAreaM2 ?? data.roofAreaM2 ?? null;
  const usableAreaM2 = roofAreaM2 === null ? null : roofAreaM2 * settings.usableFactor;
  const theoreticalMaxPanels = fullLayout?.theoreticalMaxPanels
    ?? (usableAreaM2 === null ? null : Math.floor(usableAreaM2 / settings.panelFootprintM2));
  const feasiblePanels = fullLayout?.feasiblePanels ?? null;
  const maxPanels = theoreticalMaxPanels === null ? null
    : Math.min(theoreticalMaxPanels, feasiblePanels ?? theoreticalMaxPanels);
  const recommendedPanels = Math.min(requiredPanels, maxPanels ?? requiredPanels);
  const budgetPanels = recommendedPanels ? Math.max(1, Math.floor(recommendedPanels * (settings.budgetFactor ?? 0.75))) : 0;
  const configurationPanels = { budget: budgetPanels, recommended: recommendedPanels, max: maxPanels };
  const configuration = data.configuration ?? 'RECOMMENDED';
  const chosenPanels = configuration === 'BUDGET' ? budgetPanels
    : configuration === 'MAX' ? maxPanels ?? recommendedPanels : recommendedPanels;
  const systemKw = chosenPanels * settings.panelWatt / 1000;
  const layout = fullLayout ? { ...fullLayout, panels: fullLayout.panels.slice(0, chosenPanels) } : null;

  if (maxPanels === 0) warnings.push('No panels fit within the current roof constraints.');
  if (maxPanels !== null && maxPanels > 0 && maxPanels < requiredPanels) {
    warnings.push('Roof capacity limits the system below your consumption-based target.');
  }
  if (configuration === 'MAX' && maxPanels === null) {
    warnings.push('Draw a roof or enter its area to estimate maximum roof capacity.');
  }
  if (fullLayout?.workLimitReached) {
    warnings.push('The design reached the layout search limit. The panel count is a conservative estimate.');
  }
  if (roofAreaM2 !== null && !fullLayout) warnings.push('Area-only capacity is theoretical until the roof is drawn or surveyed.');
  if (data.roofType === 'SLOPED' && fullLayout) {
    warnings.push('The satellite layout uses horizontal dimensions. Roof pitch and usable surfaces need a site survey.');
  }

  const costSlab = selectSlab(settings.costSlabs, systemKw);
  if (!costSlab) throw new Error('The settings do not cover the chosen system capacity.');
  const grossCostPaise = Math.round(systemKw * costSlab.costPerKwPaise);
  const subsidySlab = selectSlab(settings.subsidySlabs, systemKw);
  const estimatedSubsidy = subsidySlab?.amountPaise ?? Math.round(systemKw * (settings.subsidyPerKwPaise ?? 0));
  const subsidyPaise = data.propertyType === 'RESIDENTIAL' && systemKw > 0
    ? Math.min(estimatedSubsidy, settings.subsidyCapPaise ?? estimatedSubsidy)
    : 0;
  const netCostPaise = Math.max(0, grossCostPaise - subsidyPaise);

  const annualUse = monthlyUnits * 12;
  const annualGenerationUnits = systemKw * rate.genPerKwPerDay * 365;
  let cumulativeSavingsPaise = 0;
  const yearly = Array.from({ length: 25 }, (_, index): EstimateYear => {
    const generationUnits = annualGenerationUnits * (1 - settings.degradation) ** index;
    const selfConsumedUnits = Math.min(generationUnits, annualUse);
    const exportedUnits = Math.max(0, generationUnits - annualUse);
    const escalatedTariff = rate.tariffPaise * (1 + settings.escalation) ** index;
    const savingsPaise = Math.round(selfConsumedUnits * escalatedTariff + exportedUnits * settings.exportRatePaise);
    cumulativeSavingsPaise += savingsPaise;
    return { year: index + 1, generationUnits, selfConsumedUnits, exportedUnits, savingsPaise, cumulativeSavingsPaise };
  });
  const annualSavingsPaise = yearly[0].savingsPaise;
  const cumulativeBreakEvenYear = annualSavingsPaise > 0
    ? yearly.find((year) => year.cumulativeSavingsPaise >= netCostPaise)?.year ?? null
    : null;

  return {
    settingsVersion: settings.version,
    verificationStatus: 'UNVERIFIED',
    requestedCity: data.city,
    city: rate.name,
    tariffPaise: rate.tariffPaise,
    generationPerKwPerDay: rate.genPerKwPerDay,
    exportRatePaise: settings.exportRatePaise,
    degradation: settings.degradation,
    escalation: settings.escalation,
    monthlyUnits, requiredKw, recommendedPanels, chosenPanels, configuration, configurationPanels,
    theoreticalMaxPanels, feasiblePanels, roofAreaM2, usableAreaM2, systemKw,
    grossCostPaise, subsidyPaise, netCostPaise, annualGenerationUnits,
    annualSavingsPaise, cumulativeSavingsPaise,
    simplePaybackYears: annualSavingsPaise > 0 ? netCostPaise / annualSavingsPaise : null,
    cumulativeBreakEvenYear,
    annualCo2Kg: annualGenerationUnits * settings.co2KgPerUnit,
    billCoverage: Math.min(1, annualGenerationUnits / annualUse),
    yearly, layout, warnings,
  };
}
