import { splitLinks } from '@/src/utils/links';

const urls = (text: string) => splitLinks(text).flatMap((s) => (s.url ? [s.url] : []));

describe('splitLinks', () => {
  it('finds web addresses, bare domains and emails', () => {
    expect(urls('See https://a.com/x?y=1, www.b.in and cobilds.com/e/5.')).toEqual([
      'https://a.com/x?y=1',
      'https://www.b.in',
      'https://cobilds.com/e/5',
    ]);
    expect(urls('Mail me: ravi@site.co.in')).toEqual(['mailto:ravi@site.co.in']);
    expect(urls('(https://en.wikipedia.org/wiki/A_(b))')).toEqual(['https://en.wikipedia.org/wiki/A_(b)']);
  });

  it('leaves ordinary text and other schemes alone', () => {
    expect(urls('e.g. plan.pdf, 3.5 storeys. Done.In 2 days javascript://x.com')).toEqual([]);
  });

  it('keeps the whole text', () => {
    const text = 'Go to www.b.in! Now';
    expect(splitLinks(text).map((s) => s.text).join('')).toBe(text);
  });
});
