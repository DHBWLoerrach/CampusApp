import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import NfcManager, { NfcTech } from 'react-native-nfc-manager';
import convertBytesToDouble from '@/lib/nfcHelper';
import { releaseNfcScanLock } from '@/lib/nfcScanLock';
import { useThemeColor } from '@/hooks/useThemeColor';

const SCAN_TIMEOUT_MS = 5000;
const CANCEL_RETRY_MS = 250;

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

type ScanState =
  | { status: 'scanning' }
  | { status: 'result'; message: string }
  | { status: 'error'; message: string };

export default function NfcSheetScreen() {
  const background = useThemeColor({}, 'background');
  const textColor = useThemeColor({}, 'text');
  const tintColor = useThemeColor({}, 'tint');
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<ScanState>({ status: 'scanning' });

  useEffect(() => {
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
    let timedOut = false;
    let cancelled = false;
    let requestPending = false;
    let stopping: Promise<void> | null = null;

    // The only place that cancels from outside the scan (timeout or close).
    // On Android, requestTechnology registers for tag events before it sends
    // the native request, and a cancel reaches only a request that exists. So
    // the cancel is repeated until requestTechnology has settled. Once it has,
    // there is nothing to stop and the scan ends the session itself.
    const stop = () => {
      stopping ??= (async () => {
        while (requestPending) {
          await NfcManager.cancelTechnologyRequest().catch(() => {});
          if (requestPending) await sleep(CANCEL_RETRY_MS);
        }
      })();
    };

    const scan = async () => {
      try {
        await NfcManager.cancelTechnologyRequest().catch(() => {});
        // The sheet may close during any await.
        if (cancelled) return;

        timeoutHandle = setTimeout(() => {
          timedOut = true;
          stop();
        }, SCAN_TIMEOUT_MS);

        requestPending = true;
        try {
          await NfcManager.requestTechnology(NfcTech.IsoDep);
        } finally {
          requestPending = false;
          clearTimeout(timeoutHandle);
        }
        if (cancelled) return;
        if (timedOut) throw new Error('timeout');

        await NfcManager.transceive([0x5a, 0x5f, 0x84, 0x15]);
        if (cancelled) return;
        const balanceBytes = await NfcManager.transceive([0x6c, 0x1]);
        if (cancelled) return;
        const lastTransactionBytes = await NfcManager.transceive([0xf5, 0x1]);

        const { balance, lastTransaction } = convertBytesToDouble(
          balanceBytes,
          lastTransactionBytes
        );

        if (cancelled) return;
        setState({
          status: 'result',
          message: `Guthaben: ${balance}€\nLetzte Transaktion: ${lastTransaction}€\n(Angaben ohne Gewähr)`,
        });
      } catch (ex: any) {
        if (cancelled) return;
        if (timedOut) {
          setState({
            status: 'error',
            message:
              'Zeitüberschreitung – keine CampusCard erkannt. Versuche es noch einmal.',
          });
        } else {
          setState({
            status: 'error',
            message: 'NFC Fehler – bitte erneut versuchen.',
          });
          console.warn('NFC Fehler (Android):', ex);
        }
      } finally {
        // The library keeps working after a call returns, e.g. it unregisters
        // tag events a second after a cancel. NfcButton took the lock before
        // opening this sheet; it is released only after every NFC call of
        // this session has finished, so a reopened sheet cannot overlap.
        await stopping;
        await NfcManager.cancelTechnologyRequest().catch(() => {});
        releaseNfcScanLock();
      }
    };

    scan();

    // Cleanup on unmount (swipe-dismiss, hardware back, or "Fertig" button)
    return () => {
      cancelled = true;
      clearTimeout(timeoutHandle);
      stop();
    };
  }, []);

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: background,
          paddingBottom: Math.max(16, insets.bottom + 12),
        },
      ]}
    >
      {state.status === 'scanning' ? (
        <>
          <ActivityIndicator size="large" color={tintColor} />
          <Text style={[styles.text, { color: textColor }]}>
            Halte deine CampusCard an die Rückseite deines Handys. Falls sie
            nicht erkannt wird, probiere eine andere Stelle am Gerät.
          </Text>
        </>
      ) : (
        <>
          <Text style={[styles.text, { color: textColor }]} selectable>
            {state.message}
          </Text>
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Sheet schließen"
            hitSlop={8}
            style={({ pressed }) => [
              styles.button,
              { opacity: pressed ? 0.5 : 1 },
            ]}
          >
            <Text style={[styles.buttonText, { color: tintColor }]}>
              Fertig
            </Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingTop: 24,
    gap: 16,
  },
  text: {
    fontSize: 16,
    textAlign: 'center',
  },
  button: {
    marginTop: 8,
    paddingVertical: 12,
    paddingHorizontal: 28,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
