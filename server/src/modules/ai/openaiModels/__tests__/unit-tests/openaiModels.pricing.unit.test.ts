/**
 * Reading OpenAI's pricing page. The fixture keeps the page's real shapes: the
 * standard table first, the same models again at other tiers, rows per
 * modality, prices per minute and per characters, anchors inside cells, and the
 * cloud-platform tables whose prices are not ours.
 */
import { parsePricingPage } from '../../openaiModels.pricing';

const PAGE = `# Pricing

Flagship models

Standard

### Standard pricing data

| Model | Short context input | Short context output | Short context cached input | Long context input | Long context output |
| --- | --- | --- | --- | --- | --- |
| gpt-6.2-sol | $2.00 | $10.00 | $0.10 | $4.00 | $15.00 |
| gpt-5.5 (<272K context length) | $5.00 | $30.00 | $0.50 | $10.00 | $45.00 |

| Model | Input | Output | Cached input |
| --- | --- | --- | --- |
| gpt-4o-mini | $0.15 | $0.60 | $0.075 |
| gpt-5-pro | $15.00 | $1,120.00 | - |

Batch

### Batch pricing data

| Model | Input | Output | Cached input |
| --- | --- | --- | --- |
| gpt-4o-mini | $0.075 | $0.30 | - |
| batch-only | $0.01 | $0.02 | - |

Images

### Grouped Pricing Table data

| Model | Modality | Input | Output | Cached input |
| --- | --- | --- | --- | --- |
| gpt-image-2 | Image | $8.00 | $30.00 | $2.00 |
| gpt-image-2 | Text | $5.00 | - | $1.25 |

Audio

### Grouped Pricing Table data

| Model | Modality | Input | Output | Cached input |
| --- | --- | --- | --- | --- |
| gpt-4o-mini-tts | Audio | - | $12.00 | - |
| gpt-4o-mini-tts | Text | $0.60 | - | - |
| tts-1 | Text | $15.00 / 1M characters | - | - |

Transcription

### Grouped Pricing Table data

| Model | Use case | Input | Output | Estimated cost |
| --- | --- | --- | --- | --- |
| gpt-transcribe | Transcription | - | - | $0.0045 / minute |
| gpt-4o-transcribe | Transcription | $2.50 | $10.00 | $0.006 / minute |
| Whisper | Transcription | - | - | $0.006 / minute |

### Grouped Pricing Table data

| Category | Model | Input | Output | Cached input |
| --- | --- | --- | --- | --- |
| <a id="cyber-models"></a>Cyber — Trusted Access: [Daybreak](https://openai.com/daybreak/) | gpt-6-cyber (short context) | $20.00 | $100.00 | $2.00 |
| Cyber | gpt-6-cyber (long context) | $40.00 | $150.00 | $4.00 |
| Embedding | text-embedding-3-small | $0.02 | - | - |
| Moderation | omni-moderation-latest | Free | - | - |
| Cyber | gpt-none | - | - | - |

Cloud platforms

### Pricing Table data

| Model | Input | Output | Cached input |
| --- | --- | --- | --- |
| cloud-only | $9.00 | $99.00 | - |
`;

describe('parsePricingPage', () => {
  const prices = parsePricingPage(PAGE);

  it('reads the standard short-context rates', () => {
    expect(prices.get('gpt-6.2-sol')).toEqual({ input_per_1m: 2, output_per_1m: 10, cached_input_per_1m: 0.1, per_minute: null, per_1m_chars: null });
    expect(prices.get('gpt-5.5')).toMatchObject({ input_per_1m: 5, output_per_1m: 30 });
    expect(prices.get('gpt-5-pro')).toMatchObject({ input_per_1m: 15, output_per_1m: 1120, cached_input_per_1m: null });
  });

  it('never takes the batch price of a model, nor a model only the batch table has', () => {
    expect(prices.get('gpt-4o-mini')).toMatchObject({ input_per_1m: 0.15, output_per_1m: 0.6 });
    expect(prices.has('batch-only')).toBe(false);
  });

  it('prefers the text row of a multimodal model and fills the rest from its other rows', () => {
    expect(prices.get('gpt-image-2')).toMatchObject({ input_per_1m: 5, output_per_1m: 30 });
    expect(prices.get('gpt-4o-mini-tts')).toMatchObject({ input_per_1m: 0.6, output_per_1m: 12 });
  });

  it('reads prices per minute and per characters in their own unit', () => {
    expect(prices.get('gpt-transcribe')).toMatchObject({ input_per_1m: null, per_minute: 0.0045 });
    expect(prices.get('gpt-4o-transcribe')).toMatchObject({ input_per_1m: 2.5, per_minute: 0.006 });
    expect(prices.get('whisper-1')).toMatchObject({ per_minute: 0.006 });
    expect(prices.get('tts-1')).toMatchObject({ input_per_1m: null, per_1m_chars: 15 });
  });

  it('keeps the short-context row, reads Free as zero and skips a row with no price', () => {
    expect(prices.get('gpt-6-cyber')).toMatchObject({ input_per_1m: 20, output_per_1m: 100 });
    expect(prices.get('omni-moderation-latest')).toMatchObject({ input_per_1m: 0 });
    expect(prices.get('text-embedding-3-small')).toMatchObject({ input_per_1m: 0.02, output_per_1m: null });
    expect(prices.has('gpt-none')).toBe(false);
  });

  it('stops before the cloud-platform prices', () => {
    expect(prices.has('cloud-only')).toBe(false);
  });

  it('reads a model name past the anchors in its cell, and skips one it cannot read', () => {
    const page = [
      '| Model | Input | Output | Cached input |',
      '| --- | --- | --- | --- |',
      '| <a id="one"></a>gpt-anchored<a id="two"></a> | $1.00 | $2.00 | - |',
      '| <a id="open" gpt-unclosed | $3.00 | $4.00 | - |',
    ].join('\n');
    const read = parsePricingPage(page);
    expect([...read.keys()]).toEqual(['gpt-anchored']);
    expect(read.get('gpt-anchored')).toMatchObject({ input_per_1m: 1, output_per_1m: 2 });
  });

  it('takes a cell that is not a price, a short row and a row without a closing bar as no price there', () => {
    const page = [
      '| Model | Input | Output | Modality',
      '| --- | --- | --- | ---',
      '| gpt-odd | $soon | $2.00 | Text',
      '| gpt-short | $1.00',
      '|',
      '',
      '| Category | Model | Output |',
      '| --- | --- | --- |',
      '| Chat | gpt-output-only | $7.00 |',
      '| Chat |',
    ].join('\n');
    const read = parsePricingPage(page);
    expect(read.get('gpt-odd')).toMatchObject({ input_per_1m: null, output_per_1m: 2 });
    expect(read.get('gpt-short')).toMatchObject({ input_per_1m: 1, output_per_1m: null });
    expect(read.get('gpt-output-only')).toMatchObject({ input_per_1m: null, output_per_1m: 7 });
    expect(read.size).toBe(3);
  });

  it('answers nothing for a page without price tables', () => {
    expect(parsePricingPage('# Pricing\n\n| Speed | Note |\n| --- | --- |\n| Fast | yes |\n').size).toBe(0);
    expect(parsePricingPage('').size).toBe(0);
  });
});
