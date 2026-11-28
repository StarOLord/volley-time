import { describe, expect, it } from 'vitest';
import { parseEripLink } from '../src/shared/erip';

const tlv = (id: string, v: string, bytes = false) => `${id}${String(bytes ? Buffer.byteLength(v) : v.length).padStart(2, '0')}${v}`;

describe('платёжная ссылка ЕРИП', () => {
  it('стандартная ссылка E-POS: счёт, получатель, сумма', () => {
    const r = parseEripLink(
      'https://pay.raschet.by/?param=31517-2-131#00020101021132460010by.raschet01074440631101131517-2-13112021233440014by.epos.artpay03053151704012050110603131530393354031695802BY5914LLC%20Level%20Djim6005Gomel630466B5',
    );
    expect(r).toMatchObject({ account: '31517-2-131', recipient: 'LLC Level Djim', amountKop: 16900 });
  });

  it('без ?param=, кириллица в получателе с длиной в байтах UTF-8', () => {
    const erip = tlv('00', 'by.raschet') + tlv('01', '4440631') + tlv('10', '34462-1-3');
    const data = tlv('00', '01') + tlv('32', erip) + tlv('53', '933') + tlv('58', 'BY') + tlv('59', 'ООО Волейбол', true) + tlv('60', 'Минск', true) + '6304ABCD';
    const r = parseEripLink(`https://pay.raschet.by/#${encodeURIComponent(data)}`);
    expect(r).toMatchObject({ account: '34462-1-3', recipient: 'ООО Волейбол' });
    expect(r?.link).toContain('pay.raschet.by');
  });

  it('pay.raschet.by с нестандартными данными — принимается, ссылка не меняется', () => {
    const link = 'https://pay.raschet.by/#000201323800 10by.raschet-что-то-своё';
    const r = parseEripLink(link);
    expect(r).not.toBeNull();
    expect(r?.account).toBeNull();
  });

  it('ссылка с текстом вокруг и без https://', () => {
    expect(parseEripLink('Оплата: pay.raschet.by/?param=34462-1-3 спасибо')).toMatchObject({ account: '34462-1-3', link: 'https://pay.raschet.by/?param=34462-1-3' });
  });

  it('не ЕРИП: чужой сайт, raschet.by без данных, не ссылка', () => {
    expect(parseEripLink('https://example.com/pay')).toBeNull();
    expect(parseEripLink('https://example.com/#000201')).toBeNull();
    expect(parseEripLink('https://raschet.by/')).toBeNull();
    expect(parseEripLink('просто текст')).toBeNull();
  });
});
