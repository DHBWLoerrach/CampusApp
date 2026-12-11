import { useEffect } from 'react';
import { Alert, Vibration } from 'react-native';
import NfcManager, { NfcEvents, NfcTech } from 'react-native-nfc-manager';
import convertBytesToDouble from '@/lib/nfcHelper';
import { releaseNfcScanLock, tryAcquireNfcScanLock } from '@/lib/nfcScanLock';
import NfcTriggerCard from '@/components/canteen/NfcTriggerCard';

const RESULT_DISPLAY_MS = 5000;

export default function NfcButton() {
  useEffect(() => {
    NfcManager.isSupported().then((supported) => {
      if (supported) NfcManager.start();
    });
  }, []);

  const onPress = async () => {
    // A second requestTechnology call would fail and show an error alert.
    if (!tryAcquireNfcScanLock()) return;
    try {
      await scan();
    } finally {
      releaseNfcScanLock();
    }
  };

  const scan = async () => {
    const isNfcAvailable =
      (await NfcManager.isSupported()) && (await NfcManager.isEnabled());

    if (!isNfcAvailable) {
      Alert.alert(
        'Guthaben-Info',
        'NFC scheint von deinem Gerät nicht unterstützt zu werden.'
      );
      return;
    }

    // Resolves when iOS closes the NFC dialog, also when the user dismisses it.
    const sessionClosed = new Promise<void>((resolve) => {
      NfcManager.setEventListener(NfcEvents.SessionClosed, () => resolve());
    });
    let resultTimer: ReturnType<typeof setTimeout> | undefined;

    try {
      await NfcManager.requestTechnology(NfcTech.MifareIOS, {
        alertMessage:
          'Halte deine CampusCard an den oberen Rand deines iPhones…',
      });

      await NfcManager.sendMifareCommandIOS([0x5a, 0x5f, 0x84, 0x15]);
      const balanceBytes = await NfcManager.sendMifareCommandIOS([0x6c, 0x1]);
      const lastTransactionBytes = await NfcManager.sendMifareCommandIOS([
        0xf5, 0x1,
      ]);

      const { balance, lastTransaction } = convertBytesToDouble(
        balanceBytes,
        lastTransactionBytes
      );

      Vibration.vibrate(100);

      await NfcManager.setAlertMessageIOS(
        `Guthaben (ohne Gewähr): ${balance} €\nLetzte Transaktion: ${lastTransaction} €`
      );

      // Give the iOS NFC sheet time to show the result before closing the
      // session, unless the user closes it earlier.
      await Promise.race([
        sessionClosed,
        new Promise<void>((resolve) => {
          resultTimer = setTimeout(resolve, RESULT_DISPLAY_MS);
        }),
      ]);
    } catch (ex: any) {
      const isCancelledByUser =
        ex instanceof Error &&
        (!ex.message || ex.message.toLowerCase().includes('cancel'));

      if (!isCancelledByUser) {
        Alert.alert(
          'Fehler',
          'Beim Auslesen deiner Karte ist ein Problem aufgetreten.'
        );
        console.warn('NFC Fehler (iOS):', ex);
      }
    } finally {
      clearTimeout(resultTimer);
      NfcManager.setEventListener(NfcEvents.SessionClosed, null);
      await NfcManager.cancelTechnologyRequest().catch(() => {});
    }
  };

  return <NfcTriggerCard onPress={onPress} />;
}
