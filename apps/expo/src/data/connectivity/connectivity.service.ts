import NetInfo from '@react-native-community/netinfo';

/**
 * Connectivity service — single place to answer "are we online?".
 * The offline-first repositories gate remote calls on this.
 */
export class ConnectivityService {
  /** One-shot connectivity check. */
  async isOnline(): Promise<boolean> {
    const state = await NetInfo.fetch();
    return state.isConnected === true && state.isInternetReachable !== false;
  }

  /** Subscribe to connectivity changes; returns an unsubscribe fn. */
  onChange(listener: (online: boolean) => void): () => void {
    return NetInfo.addEventListener((state) => {
      listener(state.isConnected === true && state.isInternetReachable !== false);
    });
  }
}

export const connectivityService = new ConnectivityService();
