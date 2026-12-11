// Only one CampusCard scan may run at a time: react-native-nfc-manager holds a
// single global technology request, and a second scan cancels the first one.
// Every canteen day tab renders its own NfcButton, so the lock cannot live in
// component state.
let isLocked = false;

/** Takes the lock and returns true, or returns false if a scan is running. */
export function tryAcquireNfcScanLock(): boolean {
  if (isLocked) return false;
  isLocked = true;
  return true;
}

export function releaseNfcScanLock(): void {
  isLocked = false;
}
