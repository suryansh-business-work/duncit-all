import { describe, expect, it } from 'vitest';
import { faqJsonLd } from './mcp-page';

describe('faqJsonLd', () => {
  it('writes every question with its answer as schema.org FAQPage data', () => {
    const data = JSON.parse(faqJsonLd([
      { question: 'What does it cost?', answer: 'Nothing for hosts.' },
      { question: 'Which assistants work?', answer: 'Claude and ChatGPT.' },
    ]));

    expect(data).toEqual({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        { '@type': 'Question', name: 'What does it cost?', acceptedAnswer: { '@type': 'Answer', text: 'Nothing for hosts.' } },
        { '@type': 'Question', name: 'Which assistants work?', acceptedAnswer: { '@type': 'Answer', text: 'Claude and ChatGPT.' } },
      ],
    });
  });

  it('cannot close the script element it is written into', () => {
    const script = faqJsonLd([{ question: '</script><script>alert(1)</script>', answer: 'a < b' }]);

    expect(script).not.toContain('<');
    expect(JSON.parse(script).mainEntity[0].name).toBe('</script><script>alert(1)</script>');
    expect(JSON.parse(script).mainEntity[0].acceptedAnswer.text).toBe('a < b');
  });

  it('gives an empty FAQ for no questions', () => {
    expect(JSON.parse(faqJsonLd([])).mainEntity).toEqual([]);
  });
});
