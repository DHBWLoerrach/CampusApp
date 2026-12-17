import * as QuickActions from 'expo-quick-actions';
import {
  CAMPUS_MAP_MODAL_PARAM,
  clearQuickActions,
  getInitialQuickActionRoute,
  getQuickActionsForRole,
  resolveQuickActionTarget,
  syncQuickActionsForRole,
} from '@/lib/quickActions';

jest.mock('expo-quick-actions', () => ({
  initial: undefined,
  setItems: jest.fn(),
  addListener: jest.fn(() => ({ remove: jest.fn() })),
}));

const mockQuickActions = QuickActions as unknown as {
  initial: QuickActions.Action | undefined;
  setItems: jest.Mock;
};

describe('lib/quickActions', () => {
  beforeEach(() => {
    mockQuickActions.initial = undefined;
    mockQuickActions.setItems.mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns Gast shortcuts in exact order for Gast and null/undefined fallback', () => {
    const expectedIds = ['canteen', 'campus-map', 'locations'];
    const expectedIosTitles = ['Mensaplan', 'Campusplan', 'Standorte'];
    const expectedAndroidTitles = [
      'Mensaplan',
      'Campusplan',
      'Standorte & Anreise',
    ];

    for (const role of ['Gast', null, undefined] as const) {
      const iosActions = getQuickActionsForRole(role, 'ios');
      expect(iosActions.map((a) => a.id)).toEqual(expectedIds);
      expect(iosActions.map((a) => a.title)).toEqual(expectedIosTitles);
      expect(iosActions[2].subtitle).toBe('Anreise');

      const androidActions = getQuickActionsForRole(role, 'android');
      expect(androidActions.map((a) => a.id)).toEqual(expectedIds);
      expect(androidActions.map((a) => a.title)).toEqual(expectedAndroidTitles);
      expect(androidActions[2].subtitle).toBeUndefined();
    }
  });

  it('returns Studierende shortcuts in exact order', () => {
    const actions = getQuickActionsForRole('Studierende', 'ios');
    expect(actions.map((a) => a.id)).toEqual([
      'schedule',
      'canteen',
      'webmail',
    ]);
    expect(actions.map((a) => a.title)).toEqual([
      'Vorlesungsplan',
      'Mensaplan',
      'Webmail',
    ]);
  });

  it('returns Mitarbeitende shortcuts in exact order with platform-specific titles', () => {
    const iosActions = getQuickActionsForRole('Mitarbeitende', 'ios');
    expect(iosActions.map((a) => a.id)).toEqual([
      'aida',
      'canteen',
      'webmail',
      'intranet',
    ]);
    expect(iosActions.map((a) => a.title)).toEqual([
      'AIDA',
      'Mensaplan',
      'Webmail',
      'CampusWeb',
    ]);
    expect(iosActions.map((a) => a.subtitle)).toEqual([
      'Personalbüro',
      undefined,
      undefined,
      'Intranet',
    ]);

    const androidActions = getQuickActionsForRole('Mitarbeitende', 'android');
    expect(androidActions.map((a) => a.title)).toEqual([
      'AIDA Personalbüro',
      'Mensaplan',
      'Webmail',
      'CampusWeb',
    ]);
    expect(androidActions.every((a) => a.subtitle === undefined)).toBe(true);
  });

  it('returns Lehrbeauftragte shortcuts in exact order', () => {
    const actions = getQuickActionsForRole('Lehrbeauftragte', 'ios');
    expect(actions.map((a) => a.id)).toEqual([
      'canteen',
      'schedule',
      'webmail',
    ]);
    expect(actions.map((a) => a.title)).toEqual([
      'Mensaplan',
      'Vorlesungsplan',
      'Webmail',
    ]);
  });

  it('uses SF Symbols on iOS and Android drawable keys on Android', () => {
    const iosActions = getQuickActionsForRole('Mitarbeitende', 'ios');
    expect(iosActions.map((a) => a.icon)).toEqual([
      'symbol:person.badge.clock',
      'symbol:fork.knife',
      'symbol:envelope.open',
      'symbol:globe',
    ]);

    const androidActions = getQuickActionsForRole('Mitarbeitende', 'android');
    expect(androidActions.map((a) => a.icon)).toEqual([
      'qa_aida',
      'qa_canteen',
      'qa_webmail',
      'qa_intranet',
    ]);
  });

  it('resolves internal routes and external URL targets accurately', () => {
    expect(resolveQuickActionTarget({ id: 'canteen' })).toEqual({
      type: 'route',
      href: '/canteen',
    });
    expect(resolveQuickActionTarget({ id: 'schedule' })).toEqual({
      type: 'route',
      href: '/schedule',
    });
    expect(resolveQuickActionTarget({ id: 'campus-map' })).toEqual({
      type: 'route',
      href: {
        pathname: '/services',
        params: { modal: CAMPUS_MAP_MODAL_PARAM },
      },
    });
    expect(resolveQuickActionTarget({ id: 'locations' })).toEqual({
      type: 'url',
      url: 'https://dhbw-loerrach.de/kontakt/standorte#inhalt',
      external: false,
    });
    expect(resolveQuickActionTarget({ id: 'aida' })).toEqual({
      type: 'url',
      url: 'https://aida-dhbw.sued.cloud/',
      external: true,
    });
    expect(resolveQuickActionTarget({ id: 'webmail' })).toEqual({
      type: 'url',
      url: 'https://webmail.dhbw-loerrach.de',
      external: true,
    });
    expect(resolveQuickActionTarget({ id: 'intranet' })).toEqual({
      type: 'url',
      url: 'https://campusweb.dhbw-loerrach.de/',
      external: true,
    });
    expect(resolveQuickActionTarget({ id: 'unknown' })).toBeNull();
    expect(resolveQuickActionTarget(undefined)).toBeNull();
  });

  it('returns route href from QuickActions.initial only for route actions', () => {
    expect(getInitialQuickActionRoute()).toBeNull();

    mockQuickActions.initial = { id: 'canteen', title: 'Mensaplan' };
    expect(getInitialQuickActionRoute()).toBe('/canteen');

    mockQuickActions.initial = { id: 'aida', title: 'AIDA' };
    expect(getInitialQuickActionRoute()).toBeNull();
  });

  it('syncs quick actions and swallows errors with a warning', async () => {
    await syncQuickActionsForRole('Mitarbeitende');
    expect(mockQuickActions.setItems).toHaveBeenCalledTimes(1);

    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const error = new Error('Activity unavailable');
    mockQuickActions.setItems.mockRejectedValueOnce(error);

    await expect(syncQuickActionsForRole('Gast')).resolves.toBeUndefined();
    expect(warnSpy).toHaveBeenCalledWith(
      'Failed to update quick actions:',
      error
    );
  });

  it('clears quick actions and swallows errors with a warning', async () => {
    await clearQuickActions();
    expect(mockQuickActions.setItems).toHaveBeenCalledWith([]);

    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const error = new Error('Activity unavailable');
    mockQuickActions.setItems.mockRejectedValueOnce(error);

    await expect(clearQuickActions()).resolves.toBeUndefined();
    expect(warnSpy).toHaveBeenCalledWith(
      'Failed to clear quick actions:',
      error
    );
  });
});
