/**
 * Regression Tests for Reseller & Retailer Free Shipping,
 * Product-Only Total Calculation, and Credit Deduction.
 */

import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';

jest.mock('@react-native-async-storage/async-storage', () => {
  const innerStore = {};
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (key) => innerStore[key] || null),
      setItem: jest.fn(async (key, val) => {
        innerStore[key] = String(val);
      }),
      removeItem: jest.fn(async (key) => {
        delete innerStore[key];
      }),
      multiRemove: jest.fn(async (keys) => {
        keys.forEach((k) => delete innerStore[k]);
      }),
    },
  };
});

import { computeCreditFields } from '../src/context/AuthContext';
import { getEffectivePrice } from '../src/utils/pricing';
import { api } from '../src/services/api';
import storage from '../src/services/storage';
import AuthContext from '../src/context/AuthContext';
import { CartProvider, useCart } from '../src/context/CartContext';

describe('B2B (Reseller & Retailer) Shipping, Total & Credit Logic', () => {
  const originalFetch = global.fetch;

  beforeEach(async () => {
    jest.clearAllMocks();
    await storage.clearAuth();
    await storage.setCart([]);
    await storage.setCachedShippingRates([]);
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  test('computeCreditFields preserves explicit zero available_credit when limit is exhausted', () => {
    const exhaustedRetailer = {
      credit_limit: 500,
      available_credit: 0,
      balance: 500,
      credit_payment: true,
    };
    const res = computeCreditFields(exhaustedRetailer);
    expect(res.effectiveCredit).toBe(0);
    expect(res.effectiveLimit).toBe(500);
    expect(res.usedBalance).toBe(500);
    expect(res.hasCredit).toBe(true);
  });

  test('computeCreditFields calculates remaining credit and used balance accurately', () => {
    const activeRetailer = {
      credit_limit: 2000,
      available_credit: 1194,
      balance: 806,
      credit_payment: true,
    };
    const res = computeCreditFields(activeRetailer);
    expect(res.effectiveCredit).toBe(1194);
    expect(res.effectiveLimit).toBe(2000);
    expect(res.usedBalance).toBe(806);
  });

  test('api.getCustomer fallback preserves zero available_credit from /admin/staff/', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        headers: { get: () => 'application/json' },
        json: async () => ({ detail: 'Not found' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        headers: { get: () => 'application/json' },
        json: async () => [
          {
            id: 64145,
            fullname: 'Dk',
            mobile: '6381401440',
            role: 'retailer',
            credit_payment: true,
            credit_limit: 500,
            available_credit: 0,
            balance: 500,
          },
        ],
      });

    const cust = await api.getCustomer(64145, '6381401440');
    expect(cust.role).toBe('retailer');
    expect(cust.creditLimit).toBe(500);
    expect(cust.available_credit).toBe(0);
    expect(cust.balance).toBe(500);
  });

  test('getEffectivePrice applies reseller_price and retailer_price correctly', () => {
    const product = {
      id: 1227,
      name: '75GM MAHIL KUPPAIMENI SOAP(RC)',
      price: 55,
      customer_price: 55,
      retailer_price: 43,
      reseller_price: 40,
      distributor_price: 38,
    };

    expect(getEffectivePrice(product, { role: 'reseller' })).toBe(40);
    expect(getEffectivePrice(product, { role: 'retailer' })).toBe(43);
    expect(getEffectivePrice(product, { role: 'distributor' })).toBe(38);
    expect(getEffectivePrice(product, { role: 'customer' })).toBe(55);
  });

  test('getEffectivePrice gives Reseller/Retailer B2B price on Arappu/Aloe Vera Shampoo while Customer pays 65', () => {
    const arappuShampoo = {
      id: 1246,
      name: '250 Ml Ramcare ARAPPU SHAMPOO(RC)',
      price: 65,
      customer_price: 65,
      reseller_price: 49,
      retailer_price: 49,
      distributor_price: 44,
    };

    expect(getEffectivePrice(arappuShampoo, { role: 'reseller' })).toBe(49);
    expect(getEffectivePrice(arappuShampoo, { role: 'retailer' })).toBe(49);
    expect(getEffectivePrice(arappuShampoo, { role: 'distributor' })).toBe(44);
    expect(getEffectivePrice(arappuShampoo, { role: 'customer' })).toBe(65);
  });

  test('CartContext charges ZERO shipping for Reseller & Retailer across any state and keeps grandTotal === subtotal', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({ data: [] }),
    });

    const sampleProduct = {
      id: 1227,
      name: '75GM MAHIL KUPPAIMENI SOAP(RC)',
      price: 55,
      customer_price: 55,
      retailer_price: 43,
      reseller_price: 40,
    };

    for (const role of ['reseller', 'retailer']) {
      await storage.setCart([]);
      let cartState = null;

      const Probe = () => {
        cartState = useCart();
        return <Text>{String(cartState.grandTotal)}</Text>;
      };

      const authValue = {
        user: { id: 64140, role, userType: role, creditLimit: 2000, availableCredit: 1194 },
        isCreditAccount: true,
        isDistributorOrReseller: true,
        isReseller: role === 'reseller',
        isRetailer: role === 'retailer',
        isDistributor: false,
      };

      let renderer;
      await act(async () => {
        renderer = ReactTestRenderer.create(
          <AuthContext.Provider value={authValue}>
            <CartProvider>
              <Probe />
            </CartProvider>
          </AuthContext.Provider>
        );
      });

      await act(async () => {
        await cartState.addToCart(sampleProduct, 1);
        cartState.setSelectedState('Maharashtra');
      });

      const expectedPrice = role === 'reseller' ? 40 : 43;
      expect(cartState.subtotal).toBe(expectedPrice);
      expect(cartState.deliveryCharge).toBe(0);
      expect(cartState.deliveryInfo.isFree).toBe(true);
      expect(cartState.grandTotal).toBe(expectedPrice);

      await act(async () => {
        renderer.unmount();
      });
    }
  });

  test('CartContext still applies shipping for regular Customer below free threshold', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({ data: [] }),
    });

    await storage.setCart([]);
    let cartState = null;

    const Probe = () => {
      cartState = useCart();
      return <Text>{String(cartState.grandTotal)}</Text>;
    };

    const authValue = {
      user: { id: 1001, role: 'customer', userType: 'customer', creditLimit: 0, availableCredit: 0 },
      isCreditAccount: false,
      isDistributorOrReseller: false,
      isReseller: false,
      isRetailer: false,
      isDistributor: false,
    };

    let renderer;
    await act(async () => {
      renderer = ReactTestRenderer.create(
        <AuthContext.Provider value={authValue}>
          <CartProvider>
            <Probe />
          </CartProvider>
        </AuthContext.Provider>
      );
    });

    await act(async () => {
      await cartState.addToCart({ id: 1, name: 'Test Soap', price: 55, customer_price: 55 }, 1);
    });

    expect(cartState.subtotal).toBe(55);
    expect(cartState.deliveryCharge).toBe(50);
    expect(cartState.grandTotal).toBe(105);

    await act(async () => {
      renderer.unmount();
    });
  });

  test('api.createB2BOrder posts to /orders/ with shipping_charges: 0 and product-only total', async () => {
    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({ success: true, order_id: 9999 }),
    });

    const payload = {
      customer_id: 64140,
      product_amount: 43,
      shipping_charges: 0,
      total_amount: 43,
      payment_method: 'credit',
      price_category: 'retailer_price',
      items: [{ product_id: 1227, quantity: 1, price: 43, variation_id: null }],
    };

    const res = await api.createB2BOrder(payload);
    expect(res.success).toBe(true);
    expect(res.order_id).toBe(9999);

    const [calledUrl, calledOpts] = global.fetch.mock.calls[0];
    expect(calledUrl).toMatch(/\/orders\/$/);
    expect(calledOpts.method).toBe('POST');
    const sentBody = JSON.parse(calledOpts.body);
    expect(sentBody.shipping_charges).toBe(0);
    expect(sentBody.product_amount).toBe(43);
    expect(sentBody.total_amount).toBe(43);
    expect(sentBody.payment_method).toBe('credit');
  });
});
