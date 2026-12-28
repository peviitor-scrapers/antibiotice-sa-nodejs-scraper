import fs from 'fs';
import vm from 'vm';

const html = fs.readFileSync(new URL('../../docs/index.html', import.meta.url), 'utf-8');
const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');

// Runs the page's own script with a minimal fake DOM and returns the URLs it requests.
async function requestedUrls(cif) {
  const urls = [];
  const elements = {};
  const element = () => ({ textContent: '', innerHTML: '', style: {}, classList: { add() {}, remove() {} }, appendChild() {} });
  const context = {
    console: { error() {}, log() {} },
    document: {
      documentElement: { lang: '' },
      getElementById: (id) => (elements[id] ??= element()),
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: element
    },
    localStorage: { getItem: () => null, setItem() {} },
    setInterval() {},
    fetch: async (url) => {
      urls.push(url);
      const found = url.includes('company.json');
      return { ok: found, status: found ? 200 : 404, json: async () => (found ? { id: cif, company: 'X' } : { error: 'No jobs found' }) };
    }
  };
  context.window = context;
  vm.runInNewContext(script, context);
  await new Promise((resolve) => setTimeout(resolve, 50));
  return urls;
}

describe('docs/index.html company lookup', () => {
  // The scraper stores the company record under the CIF padded to 8 digits.
  it.each([
    ['677858', '00677858'],
    ['1973096', '01973096'],
    ['01973096', '01973096'],
    ['15496736', '15496736']
  ])('looks up CIF %s as %s', async (cif, stored) => {
    const lookups = (await requestedUrls(cif)).filter((url) => url.includes('/v1/company/'));
    expect(lookups).toEqual([`https://api.peviitor.ro/v1/company/?cif=${stored}`]);
  });
});
