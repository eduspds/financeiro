import { PdfParser } from './pdf.parser';

describe('PdfParser', () => {
  const parser = new PdfParser();

  it('should extract entries from Nubank-like invoice text with DD MMM format and inferred year', async () => {
    const sampleText = [
      'Fatura Dezembro 2026',
      '03 DEZ AMAZON BR 02/05 R$ 78,00',
      '05 DEZ IFOOD *RESTAURANTE 45,90',
      'Total da fatura R$ 123,90',
    ].join('\n');

    const result = await parser.parse(Buffer.from('mock'), async () => sampleText);

    expect(result).toHaveLength(2);
    expect(result[0].date.toISOString()).toBe('2026-12-03T12:00:00.000Z');
    expect(result[0].description).toBe('AMAZON BR 02/05');
    expect(result[0].amount.toFixed(2)).toBe('78.00');
    expect(result[0].sign).toBe('POSITIVE');

    expect(result[1].date.toISOString()).toBe('2026-12-05T12:00:00.000Z');
    expect(result[1].description).toBe('IFOOD *RESTAURANTE');
    expect(result[1].amount.toFixed(2)).toBe('45.90');
    expect(result[1].sign).toBe('POSITIVE');
  });

  it('should extract bank statement entries with DD/MM/YYYY and D/C or negative indicators', () => {
    const sampleText = [
      'Saldo anterior 1.000,00',
      '04/12/2026 PIX ENVIADO JOAO 250,00 D',
      '05/12/2026 TED RECEBIDA EMPRESA 3.500,00 C',
      '06/12/2026 TARIFA BANCARIA -19,90',
    ].join('\n');

    const result = parser.parseText(sampleText);

    expect(result).toHaveLength(3);
    expect(result[0]).toMatchObject({
      description: 'PIX ENVIADO JOAO',
      sign: 'NEGATIVE',
    });
    expect(result[0].amount.toFixed(2)).toBe('250.00');

    expect(result[1]).toMatchObject({
      description: 'TED RECEBIDA EMPRESA',
      sign: 'POSITIVE',
    });
    expect(result[1].amount.toFixed(2)).toBe('3500.00');

    expect(result[2]).toMatchObject({
      description: 'TARIFA BANCARIA',
      sign: 'NEGATIVE',
    });
    expect(result[2].amount.toFixed(2)).toBe('19.90');
  });
});
