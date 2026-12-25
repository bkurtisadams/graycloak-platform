// Loaded only by the browser test's intercepted module request. Browser
// clients receive their own views. No production Firebase connection exists.
import { onlineClient } from "./online.mjs?actual";
export async function connectOnline() {
  window.records = await window.readPlayerRecords();
  const user = { uid: window.playerId };
  const listeners = new Set();
  const snapshot = (path, data) => ({
    id: path.split("/").at(-1),
    exists: () => !!data,
    data: () => structuredClone(data),
  });
  const collection = (path) =>
    Object.entries(window.records)
      .filter(([key]) => key.startsWith(path + "/") && !key.slice(path.length + 1).includes("/"))
      .map(([key, value]) => snapshot(key, value));
  window.updateDocs = (next) => {
    window.records = next;
    for (const send of [...listeners]) if (listeners.has(send)) send();
  };
  const api = onlineClient({
    appSdk: { getApps: () => [], initializeApp: () => ({}) },
    authSdk: { getAuth: () => ({ currentUser: user }), onAuthStateChanged: (_, cb) => setTimeout(cb, 0) },
    fnSdk: {
      getFunctions: () => ({}),
      httpsCallable: (_, name) => async (data) => ({ data: await window.callService(name, data) }),
    },
    fsSdk: {
      getFirestore: () => ({}),
      doc: (_, ...path) => path.join("/"),
      collection: (_, path) => path,
      query: (path) => path,
      where: () => null,
      limitToLast: n=>n, orderBy: () => null,
      getDocs: async (path) => ({ docs: collection(path) }),
      onSnapshot(path, ...args) {
        const notify = args.at(-2);
        let previous;
        const send = () => {
          const docs = collection(path),
            data = window.records[path];
          const key = JSON.stringify([data, docs.map((d) => d.data())]);
          if (key === previous) return;
          previous = key;
          notify({
            ...snapshot(path, data),
            metadata: { fromCache: false },
            docs,
            docChanges: () => docs.map((doc) => ({ type: "added", doc })),
          });
        };
        listeners.add(send);
        queueMicrotask(() => {
          if (listeners.has(send)) send();
        });
        return () => listeners.delete(send);
      },
    },
  });
  window.playerApi = api;
  return api;
}
