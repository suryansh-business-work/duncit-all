import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { downloadBase64File } from '@duncit/utils';
import GstTaxPage from '../../src/pages/finance/gst-tax-page';
import { notifySuccess } from './mocks/dialogs';
import { renderWithProviders } from '../testkit';
import { gstSetupMock } from '../mocks/gst-tax.mock';
import { taxFileMock, taxReportMock, taxRow, taxSettingsMock, updateTaxSettingsMock } from '../mocks/tax-deductions.mock';

// The real downloadBase64File builds an <a> and clicks it, which jsdom can't.
vi.mock('@duncit/utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@duncit/utils')>();
  return { ...actual, downloadBase64File: vi.fn() };
});

const saved = notifySuccess as unknown as ReturnType<typeof vi.fn>;

beforeEach(() => {
  saved.mockClear();
  vi.mocked(downloadBase64File).mockClear();
});

const open = (tab: string, mocks: any[]) =>
  renderWithProviders(<GstTaxPage />, {
    mocks: [{ ...gstSetupMock(), maxUsageCount: 5 }, ...mocks],
    initialEntries: [`/gst-tax?selectedtab=${tab}`],
  });

const textbox = (name: RegExp) => screen.getByRole('textbox', { name });
const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save' }));
const form = () => screen.findByRole('form', { name: 'TDS and TCS rules' });

describe('GstTaxPage — TDS and TCS rules', () => {
  it('opens with both taxes off, under a warning to have a CA confirm them', async () => {
    open('deductions', [taxSettingsMock()]);
    await form();
    expect(screen.getByText(/Keep both switches off until a chartered accountant/)).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Deduct TDS from payouts' })).not.toBeChecked();
    expect(screen.getByRole('switch', { name: 'Collect TCS from payouts' })).not.toBeChecked();
    expect(textbox(/TDS rate \(%\)/)).toHaveValue('0.1');
    expect(screen.queryByText(/Add Duncit’s TAN/)).not.toBeInTheDocument();
  });

  it('says which registration is missing', async () => {
    open('deductions', [taxSettingsMock({ has_tan: false, has_gstin: false })]);
    await form();
    expect(screen.getByText(/Add Duncit’s TAN/)).toBeInTheDocument();
    expect(screen.getByText(/Add Duncit’s GSTIN/)).toBeInTheDocument();
  });

  it('warns about figures that differ from the law', async () => {
    open('deductions', [taxSettingsMock()]);
    await form();
    expect(screen.queryByText(/Have your CA confirm another/)).not.toBeInTheDocument();
    type(textbox(/TDS rate \(%\)/), '1');
    type(textbox(/TCS rate \(%\)/), '1');
    expect(screen.getByText(/The law sets 0\.1%/)).toBeInTheDocument();
    expect(screen.getByText(/The notified TCS rate is 0\.5%/)).toBeInTheDocument();
  });

  it('will not switch a tax on without a CA confirmation, then saves it with one', async () => {
    const update = updateTaxSettingsMock();
    open('deductions', [taxSettingsMock(), update.mock]);
    await form();
    fireEvent.click(screen.getByRole('switch', { name: 'Deduct TDS from payouts' }));
    save();
    expect(await screen.findByText('Write who confirmed these rules, and when')).toBeInTheDocument();
    expect(update.sent).toEqual([]);

    type(textbox(/CA confirmation/), 'CA A. Sharma, 2 Jan 2027');
    save();
    await waitFor(() => expect(saved).toHaveBeenCalledWith('TDS and TCS rules saved'));
    expect(update.sent[0]).toMatchObject({ tds_enabled: true, tds_rate_pct: 0.1, ca_confirmation: 'CA A. Sharma, 2 Jan 2027' });
  });

  it("shows the server's refusal under the form", async () => {
    const update = updateTaxSettingsMock('Add Duncit’s TAN before switching TDS on');
    open('deductions', [taxSettingsMock(), update.mock]);
    await form();
    type(textbox(/TDS rate \(%\)/), '0.2');
    save();
    expect(await screen.findByText('Add Duncit’s TAN before switching TDS on')).toBeInTheDocument();
    expect(saved).not.toHaveBeenCalled();
  });

  it('says so when the rules cannot be read', async () => {
    open('deductions', [taxSettingsMock({}, 'Finance access needed')]);
    expect(await screen.findByText('Finance access needed')).toBeInTheDocument();
  });
});

describe('GstTaxPage — TDS and TCS report', () => {
  it('shows the month’s totals and downloads its file', async () => {
    open('deductionReport', [taxReportMock([taxRow()]), taxFileMock()]);
    expect(await screen.findByText('TDS deducted')).toBeInTheDocument();
    expect(await screen.findByText('Asha Host')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Download CSV' }));
    await waitFor(() =>
      expect(downloadBase64File).toHaveBeenCalledWith('YQ==', 'tds-tcs-2026-12.csv', 'text/csv;charset=utf-8')
    );
  });

  it('shows why a file could not be downloaded', async () => {
    open('deductionReport', [taxReportMock([]), taxFileMock('Only Finance can read this')]);
    await screen.findByText('TDS deducted');
    fireEvent.click(screen.getByRole('button', { name: 'Download CSV' }));
    expect(await screen.findByText('Only Finance can read this')).toBeInTheDocument();
    expect(downloadBase64File).not.toHaveBeenCalled();
  });

  it('shows why the report could not be read', async () => {
    open('deductionReport', [taxReportMock([], 'Finance access needed')]);
    expect(await screen.findByText('Finance access needed')).toBeInTheDocument();
  });
});
