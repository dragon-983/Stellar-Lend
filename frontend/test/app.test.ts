import { describe, it, expect } from 'vitest';
import {
  formatAddress,
  formatCurrency,
  formatNumber,
  formatPercent,
} from '../src/lib/formatters.js';

describe('Stellar Lend Frontend Formatters & Calculations', () => {
  it('formatAddress correctly truncates ed25519 public keys', () => {
    const addr = 'GAALICE111111111111111111111111111111111111111111111111111';
    expect(formatAddress(addr, 4)).toBe('GAAL...1111');
    expect(formatAddress(addr, 6)).toBe('GAALIC...111111');
  });

  it('formatAddress safely handles empty or short inputs', () => {
    expect(formatAddress(null)).toBe('');
    expect(formatAddress(undefined)).toBe('');
    expect(formatAddress('GABC')).toBe('GABC');
  });

  it('formatCurrency formats USD amounts correctly', () => {
    expect(formatCurrency(12500.5)).toBe('$12,500.50');
    expect(formatCurrency(0)).toBe('$0.00');
    expect(formatCurrency(null)).toBe('$0.00');
  });

  it('formatPercent formats rate percentages', () => {
    expect(formatPercent(5.75)).toBe('5.75%');
    expect(formatPercent(0)).toBe('0.00%');
    expect(formatPercent(null)).toBe('0.00%');
  });

  it('formatNumber formats numbers with commas and decimals', () => {
    expect(formatNumber(100000)).toBe('100,000.00');
    expect(formatNumber(45.123, 2)).toBe('45.12');
  });
});

