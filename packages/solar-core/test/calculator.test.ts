import assert from 'node:assert/strict';
import { test } from 'node:test';
import { priceEstimate as calculate, estimateInputSchema, type EstimateInput } from '../src/pricing.js';
import { sampleSettings, settingsSchema } from '../src/settings.js';

const residential: EstimateInput = {
  city: 'Mathura',
  monthlyBillPaise: 300_000,
  propertyType: 'RESIDENTIAL',
  roofType: 'FLAT',
  roofAreaM2: 60,
};

test('reproduces the area-only Mathura sample in integer paise', () => {
  const estimate = calculate(residential, sampleSettings);
  assert.ok(Math.abs(estimate.monthlyUnits - 428.5714) < 0.0001);
  assert.equal(estimate.requiredKw, 4);
  assert.equal(estimate.theoreticalMaxPanels, 17);
  assert.equal(estimate.feasiblePanels, null);
  assert.equal(estimate.recommendedPanels, 8);
  assert.equal(estimate.systemKw, 4.32);
  assert.equal(estimate.grossCostPaise, 23_760_000);
  assert.equal(estimate.subsidyPaise, 7_800_000);
  assert.equal(estimate.netCostPaise, 15_960_000);
  assert.ok(Math.abs(estimate.annualGenerationUnits - 6307.2) < 0.000001);
  assert.equal(estimate.annualSavingsPaise, 3_949_303);
  assert.ok(Math.abs(estimate.simplePaybackYears! - 4.04) < 0.01);
  assert.equal(estimate.cumulativeBreakEvenYear, 4);
  assert.equal(estimate.yearly.length, 25);
  assert.equal(estimate.yearly[24].cumulativeSavingsPaise, estimate.cumulativeSavingsPaise);
  assert.equal(estimate.billCoverage, 1);
});

test('prefers actual units, falls back to the default city, and sizes without a roof', () => {
  const estimate = calculate({ ...residential, city: 'Unknown', roofAreaM2: undefined, monthlyUnits: 120 }, sampleSettings);
  assert.equal(estimate.city, 'Mathura');
  assert.equal(estimate.monthlyUnits, 120);
  assert.equal(estimate.requiredKw, 1);
  assert.equal(estimate.theoreticalMaxPanels, null);
  assert.equal(estimate.layout, null);
  assert.equal(estimate.recommendedPanels, 2);
  assert.ok(estimate.warnings.some((warning) => warning.includes('Unknown')));
  assert.ok(!estimate.warnings.some((warning) => warning.includes('Bill-based')));
});

test('caps a small roof and avoids reporting payback when no panels fit', () => {
  const small = calculate({ ...residential, roofAreaM2: 11 }, sampleSettings);
  assert.equal(small.recommendedPanels, 3);
  assert.equal(small.systemKw, 1.62);
  assert.equal(small.grossCostPaise, 8_910_000);
  assert.ok(small.billCoverage < 1);
  const unusable = calculate({ ...residential, roofAreaM2: 1 }, sampleSettings);
  assert.equal(unusable.chosenPanels, 0);
  assert.equal(unusable.subsidyPaise, 0);
  assert.equal(unusable.annualSavingsPaise, 0);
  assert.equal(unusable.simplePaybackYears, null);
  assert.equal(unusable.cumulativeBreakEvenYear, null);
});

test('keeps commercial and industrial subsidy at zero', () => {
  for (const propertyType of ['COMMERCIAL', 'INDUSTRIAL'] as const) {
    const estimate = calculate({ ...residential, propertyType }, sampleSettings);
    assert.equal(estimate.subsidyPaise, 0);
    assert.equal(estimate.grossCostPaise, estimate.netCostPaise);
  }
});

test('uses inclusive slab boundaries and caps per-kW subsidy', () => {
  const settings = settingsSchema.parse({
    ...sampleSettings,
    costSlabs: [{ upToKw: 2.16, costPerKwPaise: 4_000_000 }, { upToKw: null, costPerKwPaise: 5_000_000 }],
    subsidySlabs: [],
    subsidyPerKwPaise: 3_000_000,
    subsidyCapPaise: 5_000_000,
  });
  const estimate = calculate({ ...residential, monthlyUnits: 240 }, settings);
  assert.equal(estimate.systemKw, 2.16);
  assert.equal(estimate.grossCostPaise, 8_640_000);
  assert.equal(estimate.subsidyPaise, 5_000_000);
  const nextSlab = calculate({ ...residential, monthlyUnits: 241 }, settings);
  assert.equal(nextSlab.systemKw, 2.7);
  assert.equal(nextSlab.grossCostPaise, 13_500_000);
});

test('selects configurable budget and maximum counts while preserving the baseline', () => {
  const affordable = calculate({ ...residential, configuration: 'BUDGET' }, sampleSettings);
  const maximum = calculate({ ...residential, configuration: 'MAX' }, sampleSettings);
  assert.equal(affordable.recommendedPanels, 8);
  assert.equal(affordable.chosenPanels, 6);
  assert.equal(maximum.chosenPanels, 17);
  assert.ok(affordable.grossCostPaise < maximum.grossCostPaise);
});

test('a newer rate changes a new calculation while an exported estimate retains its original version', () => {
  const original = calculate(residential, sampleSettings);
  const update = settingsSchema.parse({
    ...sampleSettings, version: 2, subsidySlabs: [{ upToKw: null, amountPaise: 0 }],
  });
  const revised = calculate(residential, update);
  assert.equal(original.settingsVersion, 1);
  assert.equal(revised.settingsVersion, 2);
  assert.equal(original.subsidyPaise, 7_800_000);
  assert.equal(revised.subsidyPaise, 0);
});

test('validates missing, unbounded, unsupported, and malformed calculator values', () => {
  for (const input of [
    { ...residential, monthlyBillPaise: undefined },
    { ...residential, monthlyBillPaise: 300.01 },
    { ...residential, monthlyUnits: Infinity },
    { ...residential, monthlyUnits: -1 },
    { ...residential, roofType: 'UNKNOWN' },
    { ...residential, systemKw: 5 },
  ]) {
    assert.equal(estimateInputSchema.safeParse(input).success, false);
  }
});

test('validates settings coverage, city identity, and physical dimensions', () => {
  for (const settings of [
    { ...sampleSettings, defaultCity: 'Absent' },
    { ...sampleSettings, cities: [...sampleSettings.cities, { ...sampleSettings.cities[0], name: ' mathura ' }] },
    { ...sampleSettings, costSlabs: [{ upToKw: 3, costPerKwPaise: 500 }] },
    { ...sampleSettings, subsidySlabs: [{ upToKw: 2, amountPaise: 2 }, { upToKw: 2, amountPaise: 5 }, { upToKw: null, amountPaise: 5 }] },
    { ...sampleSettings, subsidyPerKwPaise: 50_000 },
    { ...sampleSettings, panelWidthM: 2 },
  ]) {
    assert.equal(settingsSchema.safeParse(settings).success, false);
  }
});
