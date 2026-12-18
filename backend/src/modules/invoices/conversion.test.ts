import { describe, it, expect, vi, beforeEach } from 'vitest';
import { convertQuotationToInvoice } from './conversion.service';

const mocks = vi.hoisted(() => ({
  find: vi.fn(),
  claim: vi.fn(),
  cleanup: vi.fn(),
  stage: vi.fn(),
}));
vi.mock('../quotations/quotations.service', () => ({ findQuotation: mocks.find }));
vi.mock('../documents/attachments.service', () => ({ stageAttachmentCopies: mocks.stage }));
vi.mock('../../db/prisma', () => ({
  prisma: {
    $transaction: (fn: (tx: unknown) => unknown) => fn({ quotation: { updateMany: mocks.claim } }),
  },
}));

describe('conversion preconditions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.find.mockResolvedValue({
      status: 'ACCEPTED',
      terms: 'Payment within 15 days',
      items: [],
      exchangeRateToBase: 1,
      discountValue: 0,
      adjustment: 0,
      updatedAt: new Date(0),
    });
    mocks.stage.mockResolvedValue({ copies: [], cleanup: mocks.cleanup });
  });
  it.each(['DRAFT', 'SENT', 'VIEWED', 'DECLINED', 'EXPIRED', 'CANCELLED'])(
    'blocks %s before copying files',
    async (status) => {
      mocks.find.mockResolvedValueOnce({ status, number: 'QT1' });
      await expect(convertQuotationToInvoice(1n, {}, 1)).rejects.toThrow(/accepted/);
      expect(mocks.stage).not.toHaveBeenCalled();
    },
  );
  it.each([
    { paymentTermsDays: 30 },
    { dueDate: '2027-01-17' },
    { dueDate: '2026-12-01' },
    { dueDate: '2026-12-33' },
  ])('rejects inconsistent terms %j', async (input) => {
    await expect(
      convertQuotationToInvoice(1n, { documentDate: '2026-12-18', ...input }, 1),
    ).rejects.toThrow(/payment period/);
    expect(mocks.stage).not.toHaveBeenCalled();
  });
  it('cleans staged files when another conversion won the claim', async () => {
    mocks.claim.mockResolvedValueOnce({ count: 0 });
    await expect(
      convertQuotationToInvoice(
        1n,
        { documentDate: '2026-12-18', dueDate: '2027-01-02', attachmentIds: ['2'] },
        1,
      ),
    ).rejects.toThrow(/already converted/);
    expect(mocks.stage).toHaveBeenCalledWith('QUOTATION', 1n, ['2']);
    expect(mocks.claim).toHaveBeenCalledWith({
      where: { id: 1n, status: 'ACCEPTED', deletedAt: null, updatedAt: new Date(0) },
      data: { status: 'CONVERTED', updatedById: 1 },
    });
    expect(mocks.cleanup).toHaveBeenCalledOnce();
  });
});
