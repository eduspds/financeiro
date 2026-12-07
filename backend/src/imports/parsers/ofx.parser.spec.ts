import { OfxParser } from './ofx.parser';

describe('OfxParser', () => {
  const parser = new OfxParser();

  it('should parse SGML OFX statements without closing tags', () => {
    const ofx = `
OFXHEADER:100
DATA:OFXSGML
<OFX>
  <BANKMSGSRSV1>
    <STMTTRNRS>
      <STMTRS>
        <BANKTRANLIST>
          <STMTTRN>
            <TRNTYPE>DEBIT
            <DTPOSTED>20261205120000[-3:BRT]
            <TRNAMT>-125.90
            <FITID>1
            <MEMO>SUPERMERCADO CENTRAL 02/03
          <STMTTRN>
            <TRNTYPE>CREDIT
            <DTPOSTED>20261206000000[-3:BRT]
            <TRNAMT>3500.00
            <FITID>2
            <NAME>PAGAMENTO SALARIO
        </BANKTRANLIST>
      </STMTRS>
    </STMTTRNRS>
  </BANKMSGSRSV1>
</OFX>`;

    const result = parser.parse(Buffer.from(ofx, 'utf8'));

    expect(result).toHaveLength(2);
    expect(result[0].date.toISOString()).toBe('2026-12-05T12:00:00.000Z');
    expect(result[0].description).toBe('SUPERMERCADO CENTRAL 02/03');
    expect(result[0].amount.toFixed(2)).toBe('125.90');
    expect(result[0].sign).toBe('NEGATIVE');

    expect(result[1].date.toISOString()).toBe('2026-12-06T12:00:00.000Z');
    expect(result[1].description).toBe('PAGAMENTO SALARIO');
    expect(result[1].amount.toFixed(2)).toBe('3500.00');
    expect(result[1].sign).toBe('POSITIVE');
  });

  it('should parse XML OFX statements with closing tags', () => {
    const ofx = `
<OFX>
  <BANKTRANLIST>
    <STMTTRN>
      <TRNTYPE>DEBIT</TRNTYPE>
      <DTPOSTED>20261201</DTPOSTED>
      <TRNAMT>-49.90</TRNAMT>
      <MEMO>ASSINATURA STREAMING</MEMO>
    </STMTTRN>
  </BANKTRANLIST>
</OFX>`;

    const result = parser.parse(Buffer.from(ofx, 'utf8'));

    expect(result).toHaveLength(1);
    expect(result[0].description).toBe('ASSINATURA STREAMING');
    expect(result[0].amount.toFixed(2)).toBe('49.90');
    expect(result[0].sign).toBe('NEGATIVE');
  });
});
