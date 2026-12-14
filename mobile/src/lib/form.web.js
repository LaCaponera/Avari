// Web version of form.js: collects fields and photo parts, then build()
// returns a browser FormData with each photo read as a Blob.
import { readPhoto } from '../data/photoFiles';

export function createForm() {
  const entries = [];
  return {
    append(name, value) {
      entries.push([name, value]);
    },
    async build() {
      const data = new FormData();
      for (const [name, value] of entries) {
        if (value && typeof value === 'object' && value.photoUri) {
          const blob = await readPhoto(value.photoUri);
          data.append(name, new Blob([blob], { type: value.type }), value.name);
        } else {
          data.append(name, value);
        }
      }
      return data;
    },
  };
}
