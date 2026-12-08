import { resolveUiFeatures, UI_FEATURE_IDS } from '../src';

describe('resolveUiFeatures', () => {
  it('shows every feature unless a project hides it', () => {
    expect(resolveUiFeatures(undefined)).toEqual({ features: { aircraft: true, outlets: true }, problems: [] });
    expect(resolveUiFeatures({ aircraft: false }).features).toEqual({ aircraft: false, outlets: true });
    expect(Object.keys(resolveUiFeatures({}).features)).toEqual([...UI_FEATURE_IDS]);
  });

  it('reports unknown features and non-boolean values without hiding anything', () => {
    expect(resolveUiFeatures({ planes: false, outlets: 'no' })).toEqual({
      features: { aircraft: true, outlets: true },
      problems: [
        'config.ui.features.planes is not a UI feature (use aircraft, outlets)',
        'config.ui.features.outlets must be true or false'
      ]
    });
    expect(resolveUiFeatures([]).problems).toEqual(['config.ui.features must be an object']);
  });
});
