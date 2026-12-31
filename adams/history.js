// Changing a chart is local. A denied or rate-limited History operation
// must not prevent the new page, example or stem from being drawn.
export function replaceChartUrl(url, navigation = globalThis.history) {
  try {
    navigation.replaceState(navigation.state, '', url);
    return true;
  } catch {
    return false;
  }
}
