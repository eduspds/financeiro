import { detectInstallmentFromDescription } from './installment-detector';

describe('detectInstallmentFromDescription', () => {
  it('should detect NN/TT pattern at the end of description for credit card and flag projection when remaining', () => {
    expect(
      detectInstallmentFromDescription('AMAZON BR 02/05', true),
    ).toEqual({
      installmentNumber: 2,
      totalInstallments: 5,
      projectRemainingInstallments: true,
    });
  });

  it('should detect PARC and PARCELA X DE Y patterns', () => {
    expect(
      detectInstallmentFromDescription('LOJA X PARC 03/10', true),
    ).toEqual({
      installmentNumber: 3,
      totalInstallments: 10,
      projectRemainingInstallments: true,
    });

    expect(
      detectInstallmentFromDescription('COMPRA PARCELA 4 DE 4', true),
    ).toEqual({
      installmentNumber: 4,
      totalInstallments: 4,
      projectRemainingInstallments: false,
    });
  });

  it('should not flag projectRemainingInstallments when account is not a credit card', () => {
    expect(
      detectInstallmentFromDescription('FINANCIAMENTO 02/05', false),
    ).toEqual({
      installmentNumber: 2,
      totalInstallments: 5,
      projectRemainingInstallments: false,
    });
  });

  it('should ignore invalid fractions like 15/12 or numbers above 48', () => {
    expect(
      detectInstallmentFromDescription('COMPRA DIA 15/12', true),
    ).toEqual({
      installmentNumber: null,
      totalInstallments: null,
      projectRemainingInstallments: false,
    });

    expect(
      detectInstallmentFromDescription('CODIGO 01/60', true),
    ).toEqual({
      installmentNumber: null,
      totalInstallments: null,
      projectRemainingInstallments: false,
    });
  });
});
