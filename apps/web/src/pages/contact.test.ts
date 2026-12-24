import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const page = readFileSync(new URL('./ContactPage.tsx', import.meta.url), 'utf8');

describe('contact form result messages', () => {
  it('thanks the sender after a stored message', () => {
    expect(page).toContain("'Mesajınız başarıyla alındı. Geri bildiriminiz için teşekkür ederiz!'");
    expect(page).toMatch(/response\.status === 201\)[\s\S]*?setResult\(CONTACT_SUCCESS_MESSAGE\)/);
    expect(page).not.toContain('E-posta kutusuna gönderilmedi');
  });

  it('keeps the rate limit and failure messages', () => {
    expect(page).toContain('Çok sık denedin. Bir dakika sonra tekrar yaz.');
    expect(page).toContain('Mesaj kaydedilemedi. Metni ve e-postayı kontrol et.');
    expect(page).toContain("method: 'POST'");
    expect(page).toContain('JSON.stringify({ category, email, message })');
  });
});
