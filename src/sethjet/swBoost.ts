import { get as idbGet, set as idbSet, del as idbDel, createStore as idbCreateStore } from 'idb-keyval';
import { gzipSync, gunzipSync, inflateSync, strToU8, strFromU8 } from 'fflate';

export {
  idbGet,
  idbSet,
  idbDel,
  idbCreateStore,
  gzipSync,
  gunzipSync,
  inflateSync,
  strToU8,
  strFromU8,
};
