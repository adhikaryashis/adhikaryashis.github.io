import { describe, expect, it } from 'vitest';
import {
  buildEnquiryEmail,
  EMPTY_ENQUIRY,
  MAILTO_BUDGET,
  orderedErrors,
  validateEnquiry,
  type EnquiryInput,
} from '@/features/enquiry/logic/enquiry';

const valid: EnquiryInput = {
  ...EMPTY_ENQUIRY,
  name: 'Ada Example',
  email: 'ada@example.com',
  phone: '+1 (555) 010-2030',
  location: 'Example City',
  propertyType: 'Apartment',
  projectType: 'Renovation',
  area: '120 m²',
  budget: 'Mid-range',
  services: ['Interior design', 'Lighting design'],
  description: 'A two-bedroom apartment with poor daylight in the living room & kitchen.',
};

describe('validateEnquiry', () => {
  it('accepts a complete enquiry', () => {
    expect(validateEnquiry(valid)).toEqual({});
  });

  it('requires name, email, property type, project type and description', () => {
    const errors = validateEnquiry(EMPTY_ENQUIRY);
    expect(Object.keys(errors).sort()).toEqual([
      'description',
      'email',
      'name',
      'projectType',
      'propertyType',
    ]);
  });

  it('rejects malformed email and phone but allows an empty phone', () => {
    expect(validateEnquiry({ ...valid, email: 'ada@' }).email).toMatch(/format/);
    expect(validateEnquiry({ ...valid, phone: 'call me' }).phone).toBeDefined();
    expect(validateEnquiry({ ...valid, phone: '' }).phone).toBeUndefined();
  });

  it('requires a meaningful description', () => {
    expect(validateEnquiry({ ...valid, description: 'Hi' }).description).toMatch(/at least/);
    expect(validateEnquiry({ ...valid, description: '   ' }).description).toMatch(/Tell us/);
  });

  it('orders errors to match the form', () => {
    const fields = orderedErrors(validateEnquiry(EMPTY_ENQUIRY)).map((e) => e.field);
    expect(fields).toEqual(['name', 'email', 'propertyType', 'projectType', 'description']);
  });
});

describe('buildEnquiryEmail', () => {
  it('builds an encoded mailto link with a structured body', () => {
    const email = buildEnquiryEmail(valid, 'studio@example.com');
    expect(email.href.startsWith('mailto:studio@example.com?subject=')).toBe(true);
    expect(email.truncated).toBe(false);
    expect(email.subject).toBe('Project enquiry — Renovation — Ada Example');
    const body = decodeURIComponent(email.href.split('&body=')[1] ?? '');
    expect(body).toContain('Name: Ada Example');
    expect(body).toContain('Services of interest: Interior design, Lighting design');
    expect(body).toContain('living room & kitchen');
    expect(email.href).not.toMatch(/[ &]kitchen/); // ampersand and spaces are encoded
  });

  it('omits empty optional fields', () => {
    const email = buildEnquiryEmail(
      { ...valid, phone: '', area: '', services: [] },
      'studio@example.com',
    );
    expect(email.body).not.toContain('Phone:');
    expect(email.body).not.toContain('Approximate area:');
    expect(email.body).not.toContain('Services of interest');
  });

  it('shortens the description in the link to stay within the mailto budget, keeping the full copy', () => {
    const long = 'Detailed brief. '.repeat(300);
    const email = buildEnquiryEmail({ ...valid, description: long }, 'studio@example.com');
    expect(email.truncated).toBe(true);
    expect(email.href.length).toBeLessThanOrEqual(MAILTO_BUDGET);
    expect(decodeURIComponent(email.href)).toContain('Shortened to fit');
    expect(email.body).toContain(long.trim());
  });
});
