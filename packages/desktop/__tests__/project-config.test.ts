import { applyEditable, buildLayoutSpec, toEditable } from '@/main/project-config';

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
