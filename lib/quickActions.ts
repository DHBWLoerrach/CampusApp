import { Platform } from 'react-native';
import * as QuickActions from 'expo-quick-actions';
import type { Href } from 'expo-router';
import type { Role } from '@/constants/Roles';

export const DEFAULT_QUICK_ACTION_ROLE: Role = 'Gast';

export type QuickActionId =
  | 'canteen'
  | 'schedule'
  | 'campus-map'
  | 'locations'
  | 'webmail'
  | 'aida'
  | 'intranet';

export type QuickActionTarget =
  | { type: 'route'; href: Href }
  | { type: 'url'; url: string; external: boolean };

type QuickActionDefinition = {
  id: QuickActionId;
  title: string;
  iosTitle?: string;
  iosSubtitle?: string;
  iosIcon: NonNullable<QuickActions.Action['icon']>;
  androidIcon: string;
  target: QuickActionTarget;
};

export const CAMPUS_MAP_MODAL_PARAM = 'campus-map';

const QUICK_ACTION_DEFINITIONS: Record<QuickActionId, QuickActionDefinition> = {
  canteen: {
    id: 'canteen',
    title: 'Mensaplan',
    iosIcon: 'symbol:fork.knife',
    androidIcon: 'qa_canteen',
    target: { type: 'route', href: '/canteen' },
  },
  schedule: {
    id: 'schedule',
    title: 'Vorlesungsplan',
    iosIcon: 'symbol:calendar',
    androidIcon: 'qa_schedule',
    target: { type: 'route', href: '/schedule' },
  },
  'campus-map': {
    id: 'campus-map',
    title: 'Campusplan',
    iosIcon: 'symbol:map',
    androidIcon: 'qa_campus_map',
    target: {
      type: 'route',
      href: {
        pathname: '/services',
        params: { modal: CAMPUS_MAP_MODAL_PARAM },
      },
    },
  },
  locations: {
    id: 'locations',
    title: 'Standorte & Anreise',
    iosTitle: 'Standorte',
    iosSubtitle: 'Anreise',
    iosIcon: 'symbol:mappin.and.ellipse',
    androidIcon: 'qa_locations',
    target: {
      type: 'url',
      url: 'https://dhbw-loerrach.de/kontakt/standorte#inhalt',
      external: false,
    },
  },
  webmail: {
    id: 'webmail',
    title: 'Webmail',
    iosIcon: 'symbol:envelope.open',
    androidIcon: 'qa_webmail',
    target: {
      type: 'url',
      url: 'https://webmail.dhbw-loerrach.de',
      external: true,
    },
  },
  aida: {
    id: 'aida',
    title: 'AIDA Personalbüro',
    iosTitle: 'AIDA',
    iosSubtitle: 'Personalbüro',
    iosIcon: 'symbol:person.badge.clock',
    androidIcon: 'qa_aida',
    target: {
      type: 'url',
      url: 'https://aida-dhbw.sued.cloud/',
      external: true,
    },
  },
  intranet: {
    id: 'intranet',
    title: 'CampusWeb',
    iosSubtitle: 'Intranet',
    iosIcon: 'symbol:globe',
    androidIcon: 'qa_intranet',
    target: {
      type: 'url',
      url: 'https://campusweb.dhbw-loerrach.de/',
      external: true,
    },
  },
};

const ROLE_QUICK_ACTION_IDS: Record<Role, readonly QuickActionId[]> = {
  Gast: ['canteen', 'campus-map', 'locations'],
  Studierende: ['schedule', 'canteen', 'webmail'],
  Mitarbeitende: ['aida', 'canteen', 'webmail', 'intranet'],
  Lehrbeauftragte: ['canteen', 'schedule', 'webmail'],
};

function isQuickActionId(id: string): id is QuickActionId {
  return Object.prototype.hasOwnProperty.call(QUICK_ACTION_DEFINITIONS, id);
}

export function getQuickActionsForRole(
  role: Role | null | undefined,
  platform: string = Platform.OS
): QuickActions.Action[] {
  const effectiveRole: Role = role ?? DEFAULT_QUICK_ACTION_ROLE;
  const ids = ROLE_QUICK_ACTION_IDS[effectiveRole];

  return ids.map((id) => {
    const def = QUICK_ACTION_DEFINITIONS[id];
    const isIos = platform === 'ios';
    const action: QuickActions.Action = {
      id: def.id,
      title: isIos ? (def.iosTitle ?? def.title) : def.title,
      icon: isIos ? def.iosIcon : def.androidIcon,
    };
    if (isIos && def.iosSubtitle) {
      action.subtitle = def.iosSubtitle;
    }
    return action;
  });
}

export function resolveQuickActionTarget(
  action: Pick<QuickActions.Action, 'id'> | null | undefined
): QuickActionTarget | null {
  if (!action?.id || !isQuickActionId(action.id)) {
    return null;
  }
  return QUICK_ACTION_DEFINITIONS[action.id].target;
}

export function getInitialQuickActionRoute(): Href | null {
  const target = resolveQuickActionTarget(QuickActions.initial);
  return target?.type === 'route' ? target.href : null;
}

export async function syncQuickActionsForRole(
  role: Role | null | undefined
): Promise<void> {
  try {
    await QuickActions.setItems(getQuickActionsForRole(role));
  } catch (error) {
    console.warn('Failed to update quick actions:', error);
  }
}

export async function clearQuickActions(): Promise<void> {
  try {
    await QuickActions.setItems([]);
  } catch (error) {
    console.warn('Failed to clear quick actions:', error);
  }
}
