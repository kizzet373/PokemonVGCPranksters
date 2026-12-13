import { publicDataUrl } from './publicDataUrl';

let descriptionRequest;

export function loadChampionsDescriptions() {
  descriptionRequest ??= fetch(publicDataUrl('champions-descriptions.json'))
    .then((response) => {
      if (!response.ok) throw new Error('Descriptions unavailable');
      return response.json();
    }).catch(() => {
      descriptionRequest = undefined;
      return null;
    });
  return descriptionRequest;
}
