export const stages = ['NEW', 'CONTACTED', 'SITE_VISIT_SCHEDULED', 'QUOTED', 'WON', 'LOST'] as const;
export type Stage = typeof stages[number];

export const stageLabels: Record<Stage, string> = {
  NEW: 'New',
  CONTACTED: 'Contacted',
  SITE_VISIT_SCHEDULED: 'Visit scheduled',
  QUOTED: 'Quoted',
  WON: 'Won',
  LOST: 'Lost',
};

export const stageColors: Record<Stage, string> = {
  NEW: '#91b6a3',
  CONTACTED: '#83a7c5',
  SITE_VISIT_SCHEDULED: '#aa96c5',
  QUOTED: '#d8a45e',
  WON: '#3d845a',
  LOST: '#bc7871',
};

export type Lead = {
  _id: string;
  name: string;
  email?: string;
  phone?: string;
  city?: string;
  propertyType?: string;
  message?: string;
  stage: Stage;
  slotId?: string;
  createdAt: string;
  nextFollowUpAt?: string;
  assignedTo?: string | { _id: string; name: string } | null;
  timeline?: { _id?: string; type: string; text?: string; at: string; by?: string | { name: string } }[];
  estimates?: Estimate[];
  quote?: { amountPaise: number; pdfUrl?: string };
  wonValuePaise?: number;
  finalSystemKw?: number;
  lostReason?: string;
};

export type Estimate = {
  settingsVersion: number;
  createdAt?: string;
  inputs?: Record<string, unknown>;
  result?: Record<string, unknown>;
  geometry?: unknown;
  layout?: unknown;
};

export type Slot = {
  _id: string;
  start: string;
  end: string;
  capacity: number;
  booked: number;
  salesUserId?: string | { _id: string; name: string };
};

export type TeamUser = {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  role: 'ADMIN' | 'SALES';
  isActive: boolean;
};

export function following(stage: Stage): Stage | undefined {
  const order = stages.indexOf(stage);
  return order >= 0 && order < 4 ? stages[order + 1] : undefined;
}

export function allowedStages(stage: Stage): Stage[] {
  const next = following(stage);
  return next ? [next, 'LOST'] : [];
}

export function ownerName(owner: Lead['assignedTo'], people: TeamUser[] = []) {
  return owner && typeof owner === 'object' ? owner.name : people.find((person) => person._id === owner)?.name || (owner ? 'Assigned' : 'Unassigned');
}
