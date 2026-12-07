import { CsvParser } from './csv.parser';

describe('CsvParser', () => {
  const parser = new CsvParser();

  it('should parse semicolon-separated Brazilian CSV with DD/MM/YYYY dates and BR decimal amounts', () => {
    const csv = [
      'Data;Descrição;Valor',
      '05/12/2026;Mercado Bairro;-1.234,56',
      '06/12/2026;Reembolso Pix;250,00',
    ].join('\n');

    const result = parser.parse(Buffer.from(csv, 'utf8'));

    expect(result).toHaveLength(2);
    expect(result[0].date.toISOString()).toBe('2026-12-05T12:00:00.000Z');
    expect(result[0].description).toBe('Mercado Bairro');
    expect(result[0].amount.toFixed(2)).toBe('1234.56');
    expect(result[0].sign).toBe('NEGATIVE');

    expect(result[1].date.toISOString()).toBe('2026-12-06T12:00:00.000Z');
    expect(result[1].description).toBe('Reembolso Pix');
    expect(result[1].amount.toFixed(2)).toBe('250.00');
    expect(result[1].sign).toBe('POSITIVE');
  });

  it('should parse comma-separated Nubank-style CSV with YYYY-MM-DD dates and US decimal amounts', () => {
    const csv = [
      'date,title,amount',
      '2026-12-03,"AMAZON BR 02/05",78.00',
      '2026-12-04,Estorno Loja,-45.50',
    ].join('\n');

    const result = parser.parse(Buffer.from(csv, 'utf8'));

    expect(result).toHaveLength(2);
    expect(result[0].date.toISOString()).toBe('2026-12-03T12:00:00.000Z');
    expect(result[0].description).toBe('AMAZON BR 02/05');
    expect(result[0].amount.toFixed(2)).toBe('78.00');
    expect(result[0].sign).toBe('POSITIVE');

    expect(result[1].date.toISOString()).toBe('2026-12-04T12:00:00.000Z');
    expect(result[1].description).toBe('Estorno Loja');
    expect(result[1].amount.toFixed(2)).toBe('45.50');
    expect(result[1].sign).toBe('NEGATIVE');
  });
});
