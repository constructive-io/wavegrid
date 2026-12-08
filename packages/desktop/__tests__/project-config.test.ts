import { applyEditable, buildLayoutSpec, toEditable } from '@/main/project-config';
import {
  aircraftPolicyEditor, editPolicyBasics, editPolicyJson, parseAircraftPolicy, readPolicyBasics, validatePolicyEditor
} from '@/renderer/lib/aircraft-policy';

describe('desktop aircraft policy validation', () => {
  it('distinguishes bad JSON from invalid policy and explains how to disable it', () => {
    expect(parseAircraftPolicy('{', true)).toEqual({ error: 'Enter valid aircraft policy JSON.' });
    expect(parseAircraftPolicy('{"enabled":true}', false).error).toMatch(/latitude and longitude/);
    expect(parseAircraftPolicy('', true).error).toMatch(/enabled to false/);
    expect(parseAircraftPolicy('', false)).toEqual({});
  });

  it('keeps basic edits when Advanced JSON changes and reflects later JSON edits in the controls', () => {
    const saved = aircraftPolicyEditor({ site: { lat: 10, lon: 20 }, radiusNm: 2.123456, autoOff: true });
    const basicEdit = editPolicyBasics(saved, { enabled: false, lat: '11', radiusMi: '4' });
    expect(basicEdit.advancedEdited).toBe(false);
    const basicPolicy = JSON.parse(basicEdit.json);
    expect(basicPolicy).toEqual({
      enabled: false, site: { lat: 11, lon: 20 }, radiusNm: readPolicyBasics(basicEdit).radiusNm, autoOff: true
    });
    expect(basicPolicy.radiusNm * 1852 / 1609.344).toBeCloseTo(4);
    const advancedEdit = editPolicyJson(basicEdit, JSON.stringify({
      ...basicPolicy, site: { ...basicPolicy.site, lon: 21 }, lookaheadSec: 15
    }), saved.json);
    expect(advancedEdit.advancedEdited).toBe(true);
    expect(advancedEdit.basics).toEqual({ enabled: false, lat: '11', lon: '21', radiusMi: '4' });
    const finalEdit = editPolicyBasics(advancedEdit, { lat: '12' });
    expect(parseAircraftPolicy(finalEdit.json, true).policy).toMatchObject({
      enabled: false, site: { lat: 12, lon: 21 }, radiusNm: basicPolicy.radiusNm, lookaheadSec: 15, autoOff: true
    });
  });

  it('preserves untouched radius precision and the off default while creating a policy', () => {
    const saved = aircraftPolicyEditor({ site: { lat: 10, lon: 20 }, radiusNm: 2.123456 });
    const edit = editPolicyBasics(saved, { lon: '21' });
    expect(readPolicyBasics(edit).radiusNm).toBe(2.123456);
    const initial = aircraftPolicyEditor();
    const newPolicy = editPolicyBasics(initial, { lat: '10', lon: '20', radiusMi: '4' });
    const advanced = editPolicyJson(newPolicy, JSON.stringify({ ...JSON.parse(newPolicy.json), lookaheadSec: 15 }), initial.json);
    expect(advanced.basics.enabled).toBe(false);
    expect(parseAircraftPolicy(advanced.json, false).policy?.enabled).toBe(false);
  });

  it('reports invalid basic edits inline even after Advanced JSON was edited', () => {
    const policy = { site: { lat: 10, lon: 20 }, radiusNm: 2 };
    const saved = aircraftPolicyEditor(policy);
    const advanced = editPolicyJson(saved, JSON.stringify({ ...policy, lookaheadSec: 15 }), saved.json);
    const invalid = editPolicyBasics(advanced, { radiusMi: '0' });
    expect(validatePolicyEditor(invalid, policy)).toMatchObject({
      basicError: expect.stringContaining('radiusNm must be between'),
      advancedError: undefined,
      policy: undefined
    });
    expect(validatePolicyEditor(editPolicyBasics(invalid, { radiusMi: '4' }), policy)).toMatchObject({
      basicError: undefined,
      advancedError: undefined,
      policy: { lookaheadSec: 15 }
    });
    expect(validatePolicyEditor(editPolicyJson(advanced, '{', saved.json), policy)).toMatchObject({
      basicError: undefined,
      advancedError: 'Enter valid aircraft policy JSON.'
    });
  });

  it('keeps an Advanced validation error in the JSON editor when basic settings change', () => {
    const policy = { site: { lat: 10, lon: 20 }, radiusNm: 2 };
    const saved = aircraftPolicyEditor(policy);
    const invalidAdvanced = editPolicyJson(saved, JSON.stringify({ ...policy, lookaheadSec: 999 }), saved.json);
    const invalidBoth = editPolicyBasics(invalidAdvanced, { radiusMi: '0' });
    expect(validatePolicyEditor(invalidBoth, policy)).toMatchObject({
      basicError: expect.stringContaining('radiusNm must be between'),
      advancedError: expect.stringContaining('lookaheadSec must be between'),
      policy: undefined
    });
    const validBasics = editPolicyBasics(invalidBoth, { radiusMi: '4', lat: '11' });
    expect(validatePolicyEditor(validBasics, policy)).toMatchObject({
      basicError: undefined,
      advancedError: expect.stringContaining('lookaheadSec must be between'),
      policy: undefined
    });
  });

  it('reports a conflict between a valid protected radius and a valid warning radius in both sections', () => {
    const policy = { site: { lat: 10, lon: 20 }, radiusNm: 2 };
    const saved = aircraftPolicyEditor(policy);
    const advanced = editPolicyJson(saved, JSON.stringify({ ...policy, warningRadiusNm: 2 }), saved.json);
    expect(validatePolicyEditor(editPolicyBasics(advanced, { radiusMi: '4' }), policy)).toMatchObject({
      basicError: expect.stringContaining('warningRadiusNm must be between'),
      advancedError: expect.stringContaining('warningRadiusNm must be between'),
      policy: undefined
    });
    const atMinimum = editPolicyJson(saved, JSON.stringify({ ...policy, radiusNm: 0.01, warningRadiusNm: 0.01 }), saved.json);
    expect(validatePolicyEditor(atMinimum, policy)).toMatchObject({
      basicError: undefined,
      advancedError: undefined,
      policy: { radiusNm: 0.01, warningRadiusNm: 0.01 }
    });
  });
});

describe('buildLayoutSpec', () => {
  it('builds the round shapes the wizard offers', () => {
    expect(buildLayoutSpec({ kind: 'annulus', count: 25, innerRadius: 0.4 })).toEqual({
      kind: 'annulus',
      count: 25,
      innerRadius: 0.4
    });
    const rings = buildLayoutSpec({ kind: 'rings', ringCounts: '12,8,4,1' });
    expect(rings.kind).toBe('rings');
    expect(rings.rings?.map((r) => r.count)).toEqual([12, 8, 4, 1]);
  });

  it('rejects an incomplete or unparseable choice with a user-facing message', () => {
    expect(() => buildLayoutSpec({ kind: 'annulus' })).toThrow(/cannon count/);
    expect(() => buildLayoutSpec({ kind: 'rings', ringCounts: '  ' })).toThrow(/cannons per ring/i);
    expect(() => buildLayoutSpec({ kind: 'rings', ringCounts: '12,nope' })).toThrow(/whole number/);
    expect(() => buildLayoutSpec({ kind: 'annulus', count: 25, innerRadius: 1 })).toThrow(/innerRadius/);
  });
});

describe('editable round-trip', () => {
  it('merges simple aircraft edits without pinning advanced defaults', () => {
    const previous = { aircraftLockout: { site: { lat: 0, lon: 0 }, radiusNm: 2, autoOff: true } };
    const basics = { enabled: false, site: { lat: 1, lon: 2 }, radiusNm: 3 };
    const stored = applyEditable(previous, { ...toEditable(previous), aircraftBasics: basics });
    expect(stored.aircraftLockout).toEqual({ ...previous.aircraftLockout, ...basics });
  });

  it('preserves a newer stored aircraft policy when the desktop save omits it', () => {
    const policy = {
      enabled: true, site: { lat: 0, lon: 0 }, radiusNm: 2, pollIntervalMs: 1000,
      maxSnapshotAgeMs: 3000, maxPositionAgeMs: 3000, clearHoldMs: 3000, providers: []
    };
    const draft = toEditable({ aircraftLockout: policy });
    const updatedPolicy = { ...policy, enabled: false };
    delete draft.aircraftLockout;
    const stored = applyEditable({ aircraftLockout: updatedPolicy }, { ...draft, alpha: 0.5 });
    expect(stored.aircraftLockout).toEqual(updatedPolicy);
    expect(stored.receiver?.alpha).toBe(0.5);
    const updated = applyEditable(stored, { ...draft, aircraftLockout: policy }).aircraftLockout;
    expect(updated).toMatchObject({
      ...policy, autoOff: false, autoOn: false
    });
    expect(updated).not.toHaveProperty('warningRadiusNm');
  });

  it('sets and clears a remote receiver brain', () => {
    const base = toEditable(null);
    const stored = applyEditable(null, { ...base, receiverServer: 'wss://grace.hipzap.com/path' });
    expect(stored.receiver?.server).toBe('wss://grace.hipzap.com');
    expect(toEditable(stored).receiverServer).toBe('wss://grace.hipzap.com');
    const cleared = applyEditable(stored, { ...toEditable(stored), receiverServer: '' });
    expect(cleared.receiver).not.toHaveProperty('server');
  });

  it('stores only hidden operator UI features and keeps the rest of the UI config', () => {
    const shown = toEditable({ ui: { port: 4000 } });
    expect(shown.uiFeatures).toEqual({ aircraft: true, outlets: true });
    const hidden = applyEditable({ ui: { port: 4000 } }, { ...shown, uiFeatures: { aircraft: false, outlets: true } });
    expect(hidden.ui).toEqual({ port: 4000, features: { aircraft: false } });
    expect(toEditable(hidden).uiFeatures).toEqual({ aircraft: false, outlets: true });
    expect(applyEditable(hidden, toEditable(null)).ui).toEqual({ port: 3003 });
  });

  it('rejects a non-ws receiver brain URL', () => {
    expect(() => applyEditable(null, { ...toEditable(null), receiverServer: 'http://grace.hipzap.com' }))
      .toThrow(/ws:\/\//);
  });

  it('keeps an annulus intact through the editor', () => {
    const stored = applyEditable(null, {
      ...toEditable({ layout: { kind: 'annulus', count: 25, innerRadius: 0.5 } }),
      layout: { kind: 'annulus', count: 25, innerRadius: 0.5 }
    });
    const editable = toEditable(stored);
    expect(editable.layout).toEqual({ kind: 'annulus', count: 25, innerRadius: 0.5 });
    expect(editable.cannonCount).toBe(25);
  });

  it('shows a rings layout back as its shorthand, outermost first', () => {
    const stored = applyEditable(null, {
      ...toEditable(null),
      layout: { kind: 'rings', ringCounts: '12,8,4,1' }
    });
    const editable = toEditable(stored);
    expect(editable.layout).toEqual({ kind: 'rings', ringCounts: '12,8,4,1' });
    expect(editable.cannonCount).toBe(25);
  });
});
