/** Browser transport state. RPC failures handle server reachability independently. */
export class ConnectivityService {
  async isOnline(): Promise<boolean> {
    return typeof navigator === "undefined" || navigator.onLine;
  }
  onChange(listener: (online: boolean) => void): () => void {
    if (typeof window === "undefined") return () => {};
    const update = () => listener(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    update();
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }
}
export const connectivityService = new ConnectivityService();
