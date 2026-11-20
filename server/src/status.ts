/** Startup state shared by the API (see index.ts). */
export const status = {
  ready: false,
  error: null as string | null,
  storage: 'unknown' as string,
  storageError: null as string | null,
};
