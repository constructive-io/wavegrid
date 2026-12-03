import {
  type AircraftLockoutSettings, isRecord, MIN_PROTECTED_RADIUS_NM, updateAircraftBasics, validateAircraftLockoutSettings
} from '@wavegrid/aircraft-lockout/config';

const MILES_PER_NM = 1852 / 1609.344;
const numberField = (value: unknown) => typeof value === 'number' ? String(value) : '';

function aircraftFields(policy?: Record<string, unknown>) {
  const site = isRecord(policy?.site) ? policy.site : undefined;
  return {
    enabled: !!policy && policy.enabled !== false,
    lat: numberField(site?.lat),
    lon: numberField(site?.lon),
    radiusMi: typeof policy?.radiusNm === 'number' ? String(Number((policy.radiusNm * MILES_PER_NM).toFixed(3))) : ''
  };
}

function readPolicyObject(json: string) {
  if (!json.trim()) return {};
  try {
    const value: unknown = JSON.parse(json);
    return isRecord(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

interface AircraftPolicyEditor {
  json: string;
  basics: ReturnType<typeof aircraftFields>;
  advancedEdited: boolean;
}

export function aircraftPolicyEditor(policy?: AircraftLockoutSettings): AircraftPolicyEditor {
  return { json: policy ? JSON.stringify(policy, null, 2) : '', basics: aircraftFields(policy), advancedEdited: false };
}

export function editPolicyJson(editor: AircraftPolicyEditor, json: string, savedJson: string): AircraftPolicyEditor {
  const policy = readPolicyObject(json);
  return {
    json,
    basics: policy ? aircraftFields(json.trim() ? policy : undefined) : editor.basics,
    advancedEdited: json !== savedJson
  };
}

export function editPolicyBasics(editor: AircraftPolicyEditor, change: Partial<AircraftPolicyEditor['basics']>): AircraftPolicyEditor {
  const policy = readPolicyObject(editor.json);
  if (!policy) return editor;
  const site = isRecord(policy.site) ? policy.site : {};
  const number = (value: string) => value === '' ? null : Number(value);
  if (change.enabled !== undefined || policy.enabled === undefined) policy.enabled = change.enabled ?? editor.basics.enabled;
  if (change.lat !== undefined || change.lon !== undefined) {
    policy.site = {
      ...site,
      ...(change.lat === undefined ? {} : { lat: number(change.lat) }),
      ...(change.lon === undefined ? {} : { lon: number(change.lon) })
    };
  }
  if (change.radiusMi !== undefined && change.radiusMi !== aircraftFields(policy).radiusMi) {
    const miles = number(change.radiusMi);
    policy.radiusNm = miles === null ? null : miles / MILES_PER_NM;
  }
  return {
    ...editor,
    json: JSON.stringify(policy, null, 2),
    basics: { ...editor.basics, ...change }
  };
}

export function readPolicyBasics(editor: AircraftPolicyEditor) {
  const { enabled, lat, lon, radiusMi } = editor.basics;
  const radiusNm = readPolicyObject(editor.json)?.radiusNm;
  return {
    enabled,
    site: { lat: lat === '' ? NaN : Number(lat), lon: lon === '' ? NaN : Number(lon) },
    radiusNm: radiusMi && typeof radiusNm === 'number' ? radiusNm : NaN
  };
}

export function canEditPolicyBasics(editor: AircraftPolicyEditor) {
  return !!readPolicyObject(editor.json);
}

export function parseAircraftPolicy(text: string, hasSavedPolicy: boolean) {
  if (!text.trim()) {
    return hasSavedPolicy ? { error: 'Set enabled to false to disable the existing aircraft policy.' } : {};
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { error: 'Enter valid aircraft policy JSON.' };
  }
  return validatePolicyValue(value);
}

function validatePolicyValue(value: unknown) {
  try {
    return { policy: validateAircraftLockoutSettings(value) };
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Invalid aircraft policy.' };
  }
}

export function validatePolicyEditor(editor: AircraftPolicyEditor, saved?: AircraftLockoutSettings) {
  const basicsDirty = JSON.stringify(editor.basics) !== JSON.stringify(aircraftFields(saved));
  const basics = readPolicyBasics(editor);
  let basicError: string | undefined;
  let advancedError: string | undefined;
  let policy: AircraftLockoutSettings | undefined;
  if (editor.advancedEdited) {
    const raw = readPolicyObject(editor.json);
    if (!raw || !editor.json.trim()) {
      advancedError = parseAircraftPolicy(editor.json, !!saved).error;
    } else {
      const { enabled, site, radiusNm } = raw;
      basicError = validatePolicyValue({ enabled, site, radiusNm }).error;
      advancedError = validatePolicyValue({
        ...raw, enabled: true, site: { lat: 0, lon: 0 }, radiusNm: MIN_PROTECTED_RADIUS_NM
      }).error;
      if (!basicError && !advancedError) {
        const combined = validatePolicyValue(raw);
        policy = combined.policy;
        basicError = advancedError = combined.error;
      }
    }
  } else if (basicsDirty) {
    try { updateAircraftBasics(saved, basics); }
    catch (error) { basicError = error instanceof Error ? error.message : 'Invalid aircraft settings.'; }
  }
  return { policy, basics, basicsDirty, basicError, advancedError };
}
