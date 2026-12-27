import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import CreditVoucherPayment from './CreditVoucherPayment';
import { fetchWithAuth } from '../../../config/api';

jest.mock('../../../config/api', () => ({
  fetchWithAuth: jest.fn()
}));

describe('CreditVoucherPayment', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Object.defineProperty(window, 'crypto', {
      configurable: true,
      value: { getRandomValues: bytes => bytes.fill(1) }
    });
  });

  it('validates the voucher and submits the exact remaining cash payment', async () => {
    fetchWithAuth.mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 'voucher-id',
        amount: 20,
        remaining: 5,
        customer_name: 'Cliente'
      })
    });
    const onPay = jest.fn().mockResolvedValue(true);

    render(
      <CreditVoucherPayment
        orderId="order-id"
        saleTotal={25}
        discountAmount={0}
        customerDocumentNumber="0912345678"
        customerName="Cliente"
        printLoading={false}
        onPay={onPay}
        onCancel={jest.fn()}
        fmt={value => `$${Number(value).toFixed(2)}`}
      />
    );

    expect(screen.getByRole('heading', { name: 'VOUCHER NC' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Validar' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'COBRAR' })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Código de seguridad del voucher'), {
      target: { value: 'A1B2C3' }
    });
    fireEvent.click(screen.getByText('Validar'));

    await screen.findByText('Aplicado');
    expect(screen.queryByRole('button', { name: 'Validar' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'COBRAR' })).toBeEnabled();
    expect(screen.queryByText(/Titular:/)).not.toBeInTheDocument();
    expect(JSON.parse(fetchWithAuth.mock.calls[0][1].body)).toEqual(expect.objectContaining({
      customer_id: null,
      customer_document_number: '0912345678'
    }));
    fireEvent.click(screen.getByText('Efectivo'));
    fireEvent.change(screen.getByLabelText('Efectivo recibido para el restante'), {
      target: { value: '7' }
    });
    fireEvent.click(screen.getByText('COBRAR'));

    await waitFor(() => expect(onPay).toHaveBeenCalledWith(expect.objectContaining({
      code: 'A1B2C3',
      voucherAmount: 20,
      remainder: 5,
      remainderMethod: 'cash',
      cashReceived: 7,
      idempotencyKey: '01010101010101010101010101010101'
    })));
  });

  it('requires a real invoice customer before validating a voucher', async () => {
    const onPay = jest.fn();
    render(
      <CreditVoucherPayment
        orderId="order-id"
        saleTotal={25}
        discountAmount={0}
        customerDocumentNumber="9999999999"
        customerName="CONSUMIDOR FINAL"
        printLoading={false}
        onPay={onPay}
        onCancel={jest.fn()}
        fmt={value => `$${Number(value).toFixed(2)}`}
      />
    );

    fireEvent.change(screen.getByLabelText('Código de seguridad del voucher'), {
      target: { value: 'A1B2C3' }
    });
    fireEvent.click(screen.getByRole('button', { name: 'Validar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Ingrese la cédula/RUC y el nombre del cliente de la factura para usar el VOUCHER NC'
    );
    expect(fetchWithAuth).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Validar' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'COBRAR' })).not.toBeInTheDocument();
    expect(onPay).not.toHaveBeenCalled();
  });

  it('rejects a voucher that does not belong to the invoice customer', async () => {
    fetchWithAuth.mockResolvedValue({
      ok: false,
      json: async () => ({ error: 'El voucher pertenece a otro cliente' })
    });
    render(
      <CreditVoucherPayment
        orderId="order-id"
        saleTotal={25}
        discountAmount={0}
        customerDocumentNumber="0912345678"
        customerName="Cliente de factura"
        printLoading={false}
        onPay={jest.fn()}
        onCancel={jest.fn()}
        fmt={value => `$${Number(value).toFixed(2)}`}
      />
    );

    fireEvent.change(screen.getByLabelText('Código de seguridad del voucher'), {
      target: { value: 'A1B2C3' }
    });
    fireEvent.click(screen.getByRole('button', { name: 'Validar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('El voucher pertenece a otro cliente');
    expect(screen.getByRole('button', { name: 'Validar' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'COBRAR' })).not.toBeInTheDocument();
  });
});
