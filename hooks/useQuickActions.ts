import { useEffect, useRef } from 'react';
import * as QuickActions from 'expo-quick-actions';
import { useRouter } from 'expo-router';
import type { Role } from '@/constants/Roles';
import {
  CAMPUS_MAP_MODAL_PARAM,
  clearQuickActions,
  resolveQuickActionTarget,
  syncQuickActionsForRole,
} from '@/lib/quickActions';
import { openLink } from '@/lib/utils';

type UseQuickActionsOptions = {
  selectedRole: Role | null;
  isReady: boolean;
  canNavigate: boolean;
};

export function useQuickActions({
  selectedRole,
  isReady,
  canNavigate,
}: UseQuickActionsOptions) {
  const router = useRouter();
  const handledInitialRef = useRef<QuickActions.Action | null>(null);

  // Register home-screen shortcuts only after onboarding is complete, and keep
  // them synced on app startup and role changes.
  useEffect(() => {
    if (!isReady) return;
    if (!canNavigate) {
      void clearQuickActions();
      return;
    }
    void syncQuickActionsForRole(selectedRole);
  }, [canNavigate, isReady, selectedRole]);

  // Cold start: route shortcuts are handled directly by app/index.tsx to avoid a
  // race with LAST_TAB_KEY; URL shortcuts (e.g. AIDA, Webmail) are opened here once.
  useEffect(() => {
    if (!canNavigate) return;
    const initialAction = QuickActions.initial;
    if (!initialAction || handledInitialRef.current === initialAction) return;

    handledInitialRef.current = initialAction;
    const target = resolveQuickActionTarget(initialAction);
    if (target?.type === 'url') {
      void openLink(target.url, { external: target.external });
    }
  }, [canNavigate]);

  // Warm start: respond immediately when a shortcut is triggered while the app is running.
  useEffect(() => {
    if (!canNavigate) return;

    const subscription = QuickActions.addListener((action) => {
      const target = resolveQuickActionTarget(action);
      if (!target) return;

      if (target.type === 'url') {
        void openLink(target.url, { external: target.external });
        return;
      }

      if (action.id === 'campus-map') {
        // Include a timestamp param so re-triggering Campusplan while already
        // on /services still re-opens the modal.
        router.navigate({
          pathname: '/services',
          params: {
            modal: CAMPUS_MAP_MODAL_PARAM,
            t: String(Date.now()),
          },
        });
        return;
      }

      router.navigate(target.href);
    });

    return () => {
      subscription.remove();
    };
  }, [canNavigate, router]);
}
