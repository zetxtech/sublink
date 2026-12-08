import { describe, it, expect } from 'vitest';
import yaml from 'js-yaml';
import { parseProxyServerNameserverPolicy } from '../src/config/proxyServerDnsPolicy.js';
import { ClashConfigBuilder } from '../src/builders/ClashConfigBuilder.js';
import { CLASH_CONFIG } from '../src/config/index.js';
const parse = text => parseProxyServerNameserverPolicy(text, yaml.load);
describe('Proxy server DNS policy', () => {
 it('accepts fragments and complete policy blocks', () => {
  const expected = { '+.example.com': ['tcp://dns.example.net:8080'] };
  expect(parse(yaml.dump(expected))).toEqual(expected);
  expect(parse(yaml.dump({'proxy-server-nameserver-policy': expected}))).toEqual(expected);
 });
 it('rejects invalid mappings', () => {
  for (const value of ['- dns.example.net','example.com: []','example.com: 123','example.com: [null]','dns: { enable: true }']) expect(() => parse(value)).toThrow();
 });
 it('merges without changing ordinary nameserver policy', () => {
  const builder = new ClashConfigBuilder('', [], [], CLASH_CONFIG, 'en-US', 'mihomo', false, false, null, null, true, false, {'+.example.com':['tcp://dns.example.net:8080']});
  builder.applyProxyServerNameserverPolicy();
  expect(builder.config.dns['proxy-server-nameserver-policy']['+.example.com']).toEqual(['tcp://dns.example.net:8080']);
  expect(builder.config.dns['nameserver-policy']).toEqual(CLASH_CONFIG.dns['nameserver-policy']);
 });
});
