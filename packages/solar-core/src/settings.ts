import { z } from 'zod';

const money = z.number().int().nonnegative().max(100_000_000_000);
const upperBound = z.number().positive().max(50_000).nullable();
const cityName = z.string().trim().min(1).max(72);

export const cityKey = (name: string): string => name.trim().toLowerCase();

function validateSlabs(
  slabs: Array<{ upToKw: number | null }>,
  field: string,
  context: z.RefinementCtx,
) {
  let previous = 0;
  for (const [index, { upToKw }] of slabs.entries()) {
    const isLast = index === slabs.length - 1;
    if (isLast ? upToKw !== null : upToKw === null || upToKw <= previous) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: [field, index, 'upToKw'],
        message: 'Slab limits must increase strictly and the final slab must be open-ended.',
      });
    }
    if (upToKw !== null) previous = upToKw;
  }
}

export const settingsSchema = z.object({
  version: z.number().int().positive().max(1_000_000_000),
  defaultCity: cityName,
  cities: z.array(z.object({
    name: cityName,
    tariffPaise: money.min(1).max(100_000),
    genPerKwPerDay: z.number().min(0.1).max(12),
    active: z.boolean(),
  }).strict()).min(1).max(300),
  costSlabs: z.array(z.object({
    upToKw: upperBound,
    costPerKwPaise: money.min(1).max(100_000_000),
  }).strict()).min(1).max(50),
  subsidySlabs: z.array(z.object({
    upToKw: upperBound,
    amountPaise: money,
  }).strict()).max(50),
  subsidyPerKwPaise: money.max(100_000_000).optional(),
  subsidyCapPaise: money.optional(),
  exportRatePaise: money.max(100_000),
  panelWatt: z.number().int().min(100).max(1000),
  panelFootprintM2: z.number().positive().max(20),
  panelWidthM: z.number().min(0.4).max(4),
  panelLengthM: z.number().min(0.4).max(5),
  panelSpacingM: z.number().min(0).max(2),
  usableFactor: z.number().gt(0).max(1),
  edgeClearanceM: z.number().min(0).max(10),
  obstacleClearanceM: z.number().min(0).max(10),
  degradation: z.number().min(0).max(0.1),
  escalation: z.number().min(0).max(0.25),
  co2KgPerUnit: z.number().min(0).max(4),
  highBillThresholdPaise: money.min(1),
  budgetFactor: z.number().gt(0).max(1).optional(),
}).strict().superRefine((settings, context) => {
  const names = new Set(settings.cities.map(({ name }) => cityKey(name)));
  if (names.size !== settings.cities.length) {
    context.addIssue({
      code: z.ZodIssueCode.custom, path: ['cities'],
      message: 'City names must be unique.',
    });
  }
  if (!settings.cities.some(({ name, active }) => active && cityKey(name) === cityKey(settings.defaultCity))) {
    context.addIssue({
      code: z.ZodIssueCode.custom, path: ['defaultCity'],
      message: 'The default city must be included and active.',
    });
  }
  validateSlabs(settings.costSlabs, 'costSlabs', context);
  validateSlabs(settings.subsidySlabs, 'subsidySlabs', context);
  if (settings.subsidySlabs.length && settings.subsidyPerKwPaise !== undefined) {
    context.addIssue({
      code: z.ZodIssueCode.custom, path: ['subsidyPerKwPaise'],
      message: 'Choose a slab schedule or a per-kW subsidy.',
    });
  }
  if (settings.panelFootprintM2 < settings.panelWidthM * settings.panelLengthM) {
    context.addIssue({
      code: z.ZodIssueCode.custom, path: ['panelFootprintM2'],
      message: 'The panel footprint must cover the physical panel.',
    });
  }
});

export type CalculatorSettings = z.infer<typeof settingsSchema>;

export const sampleSettings: CalculatorSettings = settingsSchema.parse({
  version: 1,
  defaultCity: 'Mathura',
  cities: [
    { name: 'Mathura', tariffPaise: 700, genPerKwPerDay: 4, active: true },
    { name: 'Agra', tariffPaise: 720, genPerKwPerDay: 4.1, active: true },
    { name: 'New Delhi', tariffPaise: 850, genPerKwPerDay: 3.8, active: true },
  ],
  costSlabs: [{ upToKw: null, costPerKwPaise: 5_500_000 }],
  subsidySlabs: [
    { upToKw: 1, amountPaise: 3_000_000 },
    { upToKw: 2, amountPaise: 6_000_000 },
    { upToKw: null, amountPaise: 7_800_000 },
  ],
  subsidyCapPaise: 7_800_000,
  exportRatePaise: 300,
  panelWatt: 540,
  panelFootprintM2: 2.6,
  panelWidthM: 1.13,
  panelLengthM: 2.28,
  panelSpacingM: 0.03,
  usableFactor: 0.75,
  edgeClearanceM: 0.3,
  obstacleClearanceM: 0.25,
  degradation: 0.005,
  escalation: 0.04,
  co2KgPerUnit: 0.82,
  highBillThresholdPaise: 1_500_000,
  budgetFactor: 0.75,
});
