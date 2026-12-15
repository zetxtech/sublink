import { describe, it, expect } from 'vitest';
import yaml from 'js-yaml';
import { createTranslator } from '../src/i18n/index.js';
import { ClashConfigBuilder } from '../src/builders/ClashConfigBuilder.js';
import { SurgeConfigBuilder } from '../src/builders/SurgeConfigBuilder.js';
import { generateRules, getOutbounds, generateSubconverterConfig, PREDEFINED_RULE_SETS } from '../src/config/index.js';

const t = createTranslator('zh-CN');
const group = name => t(`outboundNames.${name}`);
const input = `
proxies:
  - name: US-Node
    type: ss
    server: a.example.com
    port: 443
    cipher: aes-128-gcm
    password: test
`;

describe('individually selectable AI providers', () => {
    it('keeps every provider out of the default presets but in comprehensive', () => {
        for (const name of ['Gemini', 'Muse', 'ChatGPT', 'Other AI Services']) {
            expect(PREDEFINED_RULE_SETS.balanced).not.toContain(name);
            expect(PREDEFINED_RULE_SETS.comprehensive).toContain(name);
        }
    });

    it('expands AI Services and de-duplicates individual provider selections', () => {
        expect(getOutbounds(['Gemini'])).toEqual(['Gemini']);
        const outbounds = getOutbounds(['AI Services', 'Gemini']);
        expect(new Set(outbounds).size).toBe(outbounds.length);
        expect(outbounds.filter(name => name === 'Gemini')).toHaveLength(1);
        const rules = generateRules(['AI Services', 'Gemini']);
        expect(rules.filter(rule => rule.outbound === 'Gemini')).toHaveLength(1);
        expect(rules.find(rule => rule.outbound === 'Other AI Services').site_rules).toContain('category-ai-!cn');
    });

    it('generates a standalone Gemini group without referencing the missing AI Services group', async () => {
        const built = yaml.load(await new ClashConfigBuilder(input, ['Gemini'], [], null, 'zh-CN', 'test-agent').build());
        const selector = built['proxy-groups'].find(item => item.name === group('Gemini'));
        expect(selector.proxies[0]).toBe(group('Node Select'));
        expect(built['proxy-groups'].find(item => item.name === group('AI Services'))).toBeUndefined();
        expect(built.rules).toContain(`DOMAIN-SUFFIX,gemini.google.com,${group('Gemini')}`);
    });

    it('keeps the AI Services default when it is selected as well', async () => {
        const built = yaml.load(await new ClashConfigBuilder(input, ['AI Services'], [], null, 'zh-CN', 'test-agent').build());
        expect(built['proxy-groups'].find(item => item.name === group('Gemini')).proxies[0]).toBe(group('AI Services'));
    });

    it('omits the AI default in surge and subconverter when only a provider is selected', async () => {
        const surge = await new SurgeConfigBuilder(input, ['Gemini'], [], null, 'zh-CN', 'test-agent').build();
        const line = surge.split('\n').find(value => value.startsWith(`${group('Gemini')} = select`));
        expect(line).not.toContain(group('AI Services'));
        const ini = generateSubconverterConfig({ selectedRules: ['Gemini'], lang: 'zh-CN', groupByCountry: false });
        expect(ini).toContain(`custom_proxy_group=${group('Gemini')}\`select\`[]${group('Node Select')}\``);
    });
});

describe('additional service rules', () => {
    const services = {
        Discord: 'discord', WhatsApp: 'whatsapp', Line: 'line', VK: 'vk',
        Twitch: 'twitch', SoundCloud: 'soundcloud', 'Prime Video': 'primevideo',
        PlayStation: 'playstation', Xbox: 'xbox', Nintendo: 'nintendo', 'Riot Games': 'riot',
        NVIDIA: 'nvidia', Adobe: 'adobe', Oracle: 'oracle', IBM: 'ibm', Speedtest: 'category-speedtest'
    };

    it('stays out of the default presets but in comprehensive', () => {
        for (const name of Object.keys(services)) {
            expect(PREDEFINED_RULE_SETS.balanced).not.toContain(name);
            expect(PREDEFINED_RULE_SETS.comprehensive).toContain(name);
        }
    });

    it('maps each service to its rule set and generates Clash providers', async () => {
        const rules = generateRules(Object.keys(services));
        for (const [name, ruleSet] of Object.entries(services)) {
            expect(rules.find(rule => rule.outbound === name).site_rules).toEqual([ruleSet]);
        }
        const built = yaml.load(await new ClashConfigBuilder(input, ['Discord', 'Speedtest', 'NVIDIA'], [], null, 'zh-CN', 'test-agent').build());
        expect(built['rule-providers'].discord.url).toContain('discord.mrs');
        expect(built['rule-providers']['category-speedtest'].url).toContain('category-speedtest.mrs');
        expect(built.rules).toContain(`RULE-SET,nvidia,${group('NVIDIA')}`);
    });

    it('adds site rules to Telegram alongside the existing ip rules', () => {
        const rule = generateRules(['Telegram'])[0];
        expect(rule.site_rules).toEqual(['telegram']);
        expect(rule.ip_rules).toEqual(['telegram']);
    });
});
