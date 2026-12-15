import { describe, it, expect } from 'vitest';
import yaml from 'js-yaml';
import { createTranslator } from '../src/i18n/index.js';
import { ClashConfigBuilder } from '../src/builders/ClashConfigBuilder.js';
import { SingboxConfigBuilder } from '../src/builders/SingboxConfigBuilder.js';
import { SurgeConfigBuilder } from '../src/builders/SurgeConfigBuilder.js';
import { generateRules, generateSubconverterConfig, getOutbounds } from '../src/config/index.js';

const t = createTranslator('zh-CN');
const group = name => t(`outboundNames.${name}`);
const services = {
    Gemini: ['gemini.google.com', 'generativelanguage.googleapis.com', 'alkalimakersuite-pa.clients6.google.com', 'signaler-pa.clients6.google.com'],
    ChatGPT: ['chatgpt.com', 'openai.com', 'sora.com'],
    Claude: ['claude.ai', 'anthropic.com', 'claudeusercontent.com'],
    Grok: ['grok.com', 'x.ai'],
    Muse: ['muse.ai', 'ai.meta.com'],
    'Meta AI': ['meta.ai'],
    Perplexity: ['perplexity.ai'],
    Copilot: ['copilot.com', 'copilot.microsoft.com'],
    DeepSeek: ['deepseek.com'],
    Mistral: ['mistral.ai'],
    Poe: ['poe.com', 'poecdn.net'],
    OpenRouter: ['openrouter.ai'],
    'Character AI': ['character.ai'],
    Manus: ['manus.im']
};
const serviceNames = Object.keys(services);
const aiSelection = ['AI Services', ...serviceNames, 'Google'];
const input = `
proxies:
  - name: US-Node
    type: ss
    server: a.example.com
    port: 443
    cipher: aes-128-gcm
    password: test
`;

describe('AI service groups', () => {
    it('only adds the shared catch-all when AI Services is selected', () => {
        const rules = generateRules(['AI Services', 'Google']);
        const aiRule = rules.find(rule => rule.outbound === 'AI Services');
        expect(aiRule.site_rules).toContain('category-ai-!cn');
        expect(rules.map(rule => rule.outbound)).not.toContain('Gemini');
        expect(getOutbounds(['AI Services'])).toEqual(['AI Services']);
        expect(getOutbounds(['Gemini'])).toEqual(['Gemini']);
    });

    it('emits provider rules only when the providers are selected, ahead of the catch-all', () => {
        const rules = generateRules(aiSelection);
        for (const [name, domains] of Object.entries(services)) {
            expect(rules.find(rule => rule.outbound === name).domain_suffix).toEqual(expect.arrayContaining(domains));
        }
        expect(rules.find(rule => rule.outbound === 'Gemini').domain_suffix).not.toContain('play.google.com');
        const catchAllIndex = rules.findIndex(rule => rule.outbound === 'AI Services');
        expect(catchAllIndex).toBeGreaterThan(rules.findIndex(rule => rule.outbound === 'Gemini'));
        expect(catchAllIndex).toBeLessThan(rules.findIndex(rule => rule.outbound === 'Google'));
        expect(generateRules('minimal').map(rule => rule.outbound)).not.toContain('Gemini');
        expect(getOutbounds(aiSelection)).toEqual(['AI Services', ...serviceNames, 'Google']);
    });

    it('generates Clash selectors with AI as the default and regions as alternatives', async () => {
        const built = yaml.load(await new ClashConfigBuilder(input, aiSelection, [], null, 'zh-CN', 'test-agent', true).build());
        for (const name of serviceNames) {
            const selector = built['proxy-groups'].find(item => item.name === group(name));
            expect(selector.proxies[0]).toBe(group('AI Services'));
            expect(selector.proxies).toContain('🇺🇸 美国');
        }
        for (const [name, domains] of Object.entries(services)) {
            for (const domain of domains) {
                const index = built.rules.indexOf(`DOMAIN-SUFFIX,${domain},${group(name)}`);
                expect(index).toBeGreaterThanOrEqual(0);
                expect(index).toBeLessThan(built.rules.indexOf(`RULE-SET,category-ai-!cn,${group('AI Services')}`));
            }
        }
    });

    it('generates sing-box selectors and matching routes', async () => {
        const builder = new SingboxConfigBuilder(input, aiSelection, [], null, 'zh-CN', 'test-agent', true);
        await builder.build();
        for (const name of serviceNames) {
            const selector = builder.config.outbounds.find(item => item.tag === group(name));
            expect(selector.outbounds[0]).toBe(group('AI Services'));
            expect(selector.outbounds).toContain('🇺🇸 美国');
        }
        for (const [name, domains] of Object.entries(services)) {
            expect(builder.config.route.rules.find(rule => rule.outbound === group(name)).domain_suffix).toEqual(expect.arrayContaining(domains));
        }
        expect(builder.config.route.rules.find(rule => rule.outbound === group('AI Services')).rule_set).toContain('category-ai-!cn');
    });

    it('generates Surge groups and rules', async () => {
        const text = await new SurgeConfigBuilder(input, aiSelection, [], null, 'zh-CN', 'test-agent', true).build();
        for (const name of serviceNames) {
            const line = text.split('\n').find(value => value.startsWith(`${group(name)} = select`));
            expect(line).toContain(`select, ${group('AI Services')},`);
            expect(line).toContain('🇺🇸 美国');
        }
        for (const [name, domains] of Object.entries(services)) {
            for (const domain of domains) expect(text).toContain(`DOMAIN-SUFFIX,${domain},${group(name)}`);
        }
        expect(text).toContain(`category-ai-!cn.conf,${group('AI Services')}`);
    });

    it('generates subconverter groups and rules for both country grouping modes', () => {
        for (const groupByCountry of [true, false]) {
            const ini = generateSubconverterConfig({ selectedRules: aiSelection, lang: 'zh-CN', groupByCountry });
            for (const name of serviceNames) {
                const line = ini.split('\n').find(value => value.startsWith(`custom_proxy_group=${group(name)}\``));
                expect(line).toContain(`\`select\`[]${group('AI Services')}\``);
                expect(line).toContain(groupByCountry ? '[]🇺🇸 美国' : '.*');
            }
            for (const [name, domains] of Object.entries(services)) {
                for (const domain of domains) expect(ini).toContain(`ruleset=${group(name)},[]DOMAIN-SUFFIX,${domain}`);
            }
            expect(ini).toContain(`ruleset=${group('AI Services')},[]GEOSITE,category-ai-!cn`);
        }
    });
});
