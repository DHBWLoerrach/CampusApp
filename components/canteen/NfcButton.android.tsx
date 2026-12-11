import { useEffect } from 'react';
import { Alert } from 'react-native';
import { router } from 'expo-router';
import NfcManager from 'react-native-nfc-manager';
import NfcTriggerCard from '@/components/canteen/NfcTriggerCard';
import { releaseNfcScanLock, tryAcquireNfcScanLock } from '@/lib/nfcScanLock';

export default function NfcButton() {
  useEffect(() => {
    NfcManager.isSupported().then((supported) => {
      if (supported) NfcManager.start();
    });
  }, []);

  const onPress = async () => {
    if (!tryAcquireNfcScanLock()) return;

    // Once the sheet is open it owns the lock and releases it when its NFC
    // session finishes.
    let navigated = false;
    try {
      const isNfcAvailable =
        (await NfcManager.isSupported()) && (await NfcManager.isEnabled());

      if (!isNfcAvailable) {
        Alert.alert(
          'Guthaben-Info',
          'NFC scheint von deinem Gerät nicht unterstützt zu werden.'
        );
        return;
      }

      router.push('/canteen/nfc-sheet');
      navigated = true;
    } finally {
      if (!navigated) releaseNfcScanLock();
    }
  };

  return <NfcTriggerCard onPress={onPress} />;
}
