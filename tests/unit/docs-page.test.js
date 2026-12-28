import fs from 'fs';
import vm from 'vm';

const html = fs.readFileSync(new URL('../../docs/index.html', import.meta.url), 'utf-8');
const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');

// Runs the page's own script with a minimal fake DOM and a fake API.
async function runPage({ lang, search }) {
  const elements = {};
  const element = () => ({ textContent: '', innerHTML: '', style: {}, classList: { add() {}, remove() {} }, appendChild() {} });
  const reply = (status, body) => ({ ok: status < 400, status, json: async () => body });
  const context = {
    console: { error() {}, log() {} },
    document: {
      documentElement: { lang: '' },
      getElementById: (id) => (elements[id] ??= element()),
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: element
    },
    localStorage: { getItem: () => lang, setItem() {} },
    setInterval() {},
    fetch: async (url) => {
      if (url.includes('/v1/company/')) return reply(200, { company: { id: '1', brand: 'B', status: 'activ', location: ['Iași'] } });
      if (url.includes('/v1/search/')) return reply(...search);
      return reply(200, {});
    }
  };
  context.window = context;
  vm.runInNewContext(script, context);
  await new Promise((resolve) => setTimeout(resolve, 50));
  return elements;
}

const NO_JOBS = [404, { error: 'No jobs found' }];

describe('docs/index.html', () => {
  it('shows 0 verified jobs when the API has none', async () => {
    const page = await runPage({ lang: 'ro', search: NO_JOBS });
    expect(String(page.verifiedCount.textContent)).toBe('0');
  });

  it('still shows ? when the API fails', async () => {
    const page = await runPage({ lang: 'ro', search: [500, {}] });
    expect(page.verifiedCount.textContent).toBe('?');
  });

  it('translates the company labels', async () => {
    const en = await runPage({ lang: 'en', search: NO_JOBS });
    expect(en.companyDetails.innerHTML).toContain('Cities');
    expect(en.companyDetails.innerHTML).toContain('Last scrape');
    expect(en.companyDetails.innerHTML).not.toMatch(/Orașe|Ultimul scrape/);
    const ro = await runPage({ lang: 'ro', search: NO_JOBS });
    expect(ro.companyDetails.innerHTML).toContain('Orașe');
  });
});
